import Escrow from '../models/Escrow.js';
import GatewayOrder from '../models/GatewayOrder.js';
import GatewayRefund from '../models/GatewayRefund.js';
import Project from '../models/Project.js';
import User from '../models/User.js';
import WebhookReceipt from '../models/WebhookReceipt.js';
import { CUSTOMER_PLATFORM_FEE } from '../constants/fees.js';
import { DISCOVERY_PAGE_SIZE } from '../constants/pagination.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { AppError } from '../utils/AppError.js';
import { applyVerifiedGatewayRefund } from './escrow.service.js';
import {
  confirmRazorpayAttempt,
  createRazorpayCheckout,
  syncRazorpayRefundRecord,
  verifyRazorpayCheckout,
} from './razorpayPayment.service.js';

const FEE_NOTE = `The ₹${CUSTOMER_PLATFORM_FEE} platform fee was not refunded.`;
const UNRESOLVED_ORDER_STATES = ['open', 'reconciliation_required', 'create_uncertain'];

export const createOrder = async (userId, projectId) => createRazorpayCheckout(userId, projectId);

export const verifyCheckoutPayment = async (userId, body) => verifyRazorpayCheckout(userId, body);

const reviewRefund = (refund) => ({
    id: String(refund._id),
    kind: refund.kind,
    merchantRefundId: refund.merchantRefundId,
    razorpayRefundId: refund.razorpayRefundId || null,
    gatewayStatus: refund.gatewayStatus,
    providerStatus: refund.providerStatus || '',
    amountPaise: refund.amountPaise,
    ledgerApplied: Boolean(refund.ledgerApplied),
    replacementEligible: false,
});

const reviewOrder = (order, reasons, refunds) => ({
  orderId: order.merchantOrderId,
  projectId: String(order.projectId),
  customerId: String(order.customerId),
  gateway: 'razorpay',
  razorpayMode: order.razorpayMode || null,
  razorpayOrderId: order.razorpayOrderId || null,
  razorpayPaymentId: order.razorpayPaymentId || null,
  state: order.state,
  currency: order.currency,
  fixedPricePaise: order.fixedPricePaise ?? null,
  platformFeePaise: order.platformFeePaise ?? null,
  amountPaise: order.amountPaise,
  reasons,
  refunds: refunds.map((refund) => reviewRefund(refund)),
  updatedAt: order.updatedAt,
});

export const listPaymentReviews = async ({ page = 1 } = {}) => {
  const pageNumber = Math.max(1, Number(page) || 1);
  const [stateOrders, openRefunds, failedReceipts, unfinishedEscrows] = await Promise.all([
    GatewayOrder.find({ gateway: 'razorpay', state: { $in: UNRESOLVED_ORDER_STATES } }).lean(),
    GatewayRefund.find({ gateway: 'razorpay', gatewayStatus: { $in: ['pending', 'failed'] } }).select('merchantOrderId').lean(),
    WebhookReceipt.find({ state: 'failed', merchantOrderId: { $nin: [null, ''] } }).select('merchantOrderId').lean(),
    Escrow.find({ fundingFinalized: false }).select('projectId').lean(),
  ]);
  const extraIds = [...new Set([
    ...openRefunds.map((refund) => refund.merchantOrderId),
    ...failedReceipts.map((receipt) => receipt.merchantOrderId),
  ].filter(Boolean))];
  const unfinishedProjectIds = unfinishedEscrows.map((escrow) => escrow.projectId);
  const or = [];
  if (extraIds.length) or.push({ merchantOrderId: { $in: extraIds } });
  if (unfinishedProjectIds.length) {
    or.push({ projectId: { $in: unfinishedProjectIds }, state: { $nin: ['closed', 'reconciled'] } });
  }
  const extras = or.length ? await GatewayOrder.find({ gateway: 'razorpay', $or: or }).lean() : [];
  const byOrder = new Map();
  [...stateOrders, ...extras].forEach((order) => {
    if (order?.merchantOrderId) byOrder.set(order.merchantOrderId, order);
  });
  const orderIds = [...byOrder.keys()];
  const projectIds = [...byOrder.values()].map((order) => order.projectId);
  const [refundRows, failedOrderIds, unfinishedRows] = await Promise.all([
    orderIds.length ? GatewayRefund.find({ merchantOrderId: { $in: orderIds }, gateway: 'razorpay' }).lean() : [],
    orderIds.length
      ? WebhookReceipt.distinct('merchantOrderId', { state: 'failed', merchantOrderId: { $in: orderIds } })
      : [],
    projectIds.length
      ? Escrow.find({ projectId: { $in: projectIds }, fundingFinalized: false }).select('projectId').lean()
      : [],
  ]);
  const refundsByOrder = new Map();
  refundRows.forEach((refund) => {
    const rows = refundsByOrder.get(refund.merchantOrderId) || [];
    rows.push(refund);
    refundsByOrder.set(refund.merchantOrderId, rows);
  });
  const failedSet = new Set(failedOrderIds);
  const unfinishedSet = new Set(unfinishedRows.map((escrow) => String(escrow.projectId)));
  const reviews = [...byOrder.values()].flatMap((order) => {
    const orderRefunds = refundsByOrder.get(order.merchantOrderId) || [];
    const reasons = [];
    if (order.state === 'reconciliation_required') reasons.push('reconciliation_required');
    if (order.state === 'open') reasons.push('awaiting_payment');
    if (order.state === 'create_uncertain') reasons.push('create_uncertain');
    if (orderRefunds.some((refund) => refund.gatewayStatus === 'pending')) reasons.push('refund_pending');
    if (orderRefunds.some((refund) => refund.gatewayStatus === 'failed')) reasons.push('refund_failed');
    if (failedSet.has(order.merchantOrderId) && !['paid', 'reconciled', 'closed'].includes(order.state)) {
      reasons.push('webhook_incomplete');
    }
    if (unfinishedSet.has(String(order.projectId)) && !['closed', 'reconciled'].includes(order.state)) {
      reasons.push('funding_incomplete');
    }
    if (!reasons.length) return [];
    return [reviewOrder(order, reasons, orderRefunds)];
  }).sort((left, right) => {
    const time = new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime();
    if (time !== 0) return time;
    return String(right.orderId).localeCompare(String(left.orderId));
  });
  const start = (pageNumber - 1) * DISCOVERY_PAGE_SIZE;
  return {
    reviews: reviews.slice(start, start + DISCOVERY_PAGE_SIZE),
    total: reviews.length,
    page: pageNumber,
    pageSize: DISCOVERY_PAGE_SIZE,
  };
};

const loadReviewOrder = async (merchantOrderId) => {
  const attempt = await GatewayOrder.findOne({ merchantOrderId, gateway: 'razorpay' });
  if (!attempt) {
    throw new AppError('Payment order not found', HTTP_STATUS.NOT_FOUND);
  }
  const project = await Project.findById(attempt.projectId);
  const user = await User.findById(attempt.customerId);
  if (!project || !user) {
    throw new AppError('Payment order is missing its project. No escrow was funded.', HTTP_STATUS.CONFLICT);
  }
  return { attempt, project, user };
};

export const adminReconcileOrder = async (merchantOrderId) => {
  const { attempt, project, user } = await loadReviewOrder(merchantOrderId);
  const previousState = attempt.state;
  if (!attempt.razorpayOrderId) {
    return {
      outcome: 'create_uncertain',
      resolved: false,
      funded: false,
      status: 'create_uncertain',
      previousState,
      orderState: attempt.state,
      message: 'The Razorpay order id was not saved. No second order was created and escrow was not funded.',
    };
  }
  const settled = await confirmRazorpayAttempt(attempt, project, user);
  const fresh = await GatewayOrder.findById(attempt._id);
  let outcome = 'reconciliation_required';
  if (settled.funded) outcome = settled.alreadyProcessed ? 'already_funded' : 'funded';
  else if (settled.status === 'reconciled') outcome = 'reconciled';
  else if (settled.status === 'pending' || settled.status === 'failed') outcome = 'pending';
  else if (settled.refundStatus === 'pending') outcome = 'refund_pending';
  else if (settled.refundStatus === 'failed') outcome = 'refund_failed';
  return {
    ...settled,
    outcome,
    resolved: Boolean(settled.funded || settled.status === 'reconciled'),
    previousState,
    orderState: fresh?.state || attempt.state,
  };
};

export const adminReconcileRefund = async (merchantOrderId, refundId) => {
  const { attempt } = await loadReviewOrder(merchantOrderId);
  const supplied = String(refundId || '').trim();
  const stored = supplied
    ? await GatewayRefund.findOne({
      merchantOrderId: attempt.merchantOrderId,
      gateway: 'razorpay',
      $or: [{ merchantRefundId: supplied }, { razorpayRefundId: supplied }],
    })
    : await GatewayRefund.findOne({ merchantOrderId: attempt.merchantOrderId, gateway: 'razorpay' }).sort({ createdAt: -1 });
  if (!stored || !attempt.razorpayPaymentId) {
    return {
      outcome: 'refund_unverified',
      resolved: false,
      refundStatus: stored?.gatewayStatus || null,
      message: 'No stored Razorpay refund can be reconciled. No second refund was created.',
    };
  }
  const synced = await syncRazorpayRefundRecord(stored, attempt.razorpayPaymentId);
  if (synced.gatewayStatus === 'success' && synced.kind === 'full') {
    await applyVerifiedGatewayRefund(synced);
  }
  return {
    outcome: synced.gatewayStatus === 'success' ? 'refund_success' : synced.gatewayStatus === 'failed' ? 'refund_failed' : 'refund_pending',
    resolved: synced.gatewayStatus === 'success',
    refundStatus: synced.gatewayStatus,
    message: synced.gatewayStatus === 'success'
      ? `Razorpay confirmed the refund for the project amount. ${FEE_NOTE}`
      : 'The Razorpay refund is not complete. The same refund id was kept and no second refund was created.',
  };
};
