import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { CUSTOMER_PLATFORM_FEE } from '../constants/fees.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import Escrow from '../models/Escrow.js';
import GatewayOrder from '../models/GatewayOrder.js';
import GatewayRefund from '../models/GatewayRefund.js';
import Project from '../models/Project.js';
import Transaction from '../models/Transaction.js';
import User from '../models/User.js';
import WebhookReceipt from '../models/WebhookReceipt.js';
import { AppError } from '../utils/AppError.js';
import { normalizePhone } from '../validations/phone.js';
import { lockEscrow, applyVerifiedGatewayRefund } from './escrow.service.js';
import { chargePaise, rupeesToPaise } from './paymentMoney.js';
import { newMerchantOrderId, newMerchantRefundId } from './merchantIds.js';
import {
  RazorpayRequestError,
  createRazorpayOrder,
  createRazorpayRefund,
  fetchRazorpayOrder,
  fetchRazorpayOrderPayments,
  fetchRazorpayRefund,
  isDuplicateReceiptError,
  selectRazorpayTarget,
  verifyRazorpayCheckoutSignature,
  verifyRazorpayWebhookSignature,
} from './razorpay.client.js';

const WEBHOOK_PROCESSING_STALE_MS = 90_000;
const FEE_NOTE = `The ₹${CUSTOMER_PLATFORM_FEE} platform fee was not refunded.`;

const indianMobile = (user) => {
  const normalized = normalizePhone(user?.phone);
  if (!normalized.ok || normalized.country !== 'IN' || !/^\d{10}$/.test(normalized.nationalNumber)) {
    return null;
  }
  return normalized.nationalNumber;
};

const gatewayFailure = (error) => {
  const status = error instanceof RazorpayRequestError ? error.status : 502;
  if (status === 429 || status === 504) {
    return new AppError(
      'The payment provider is busy or timed out. No escrow was funded.',
      HTTP_STATUS.SERVICE_UNAVAILABLE,
    );
  }
  return new AppError(
    'The payment provider could not complete this request. No escrow was funded.',
    HTTP_STATUS.BAD_GATEWAY,
  );
};

const assertPaymentsOpen = () => {
  if (!env.PAYMENTS_ENABLED) {
    throw new AppError('Payments are disabled. No escrow was funded.', HTTP_STATUS.SERVICE_UNAVAILABLE);
  }
  if (env.PAYMENT_GATEWAY !== 'razorpay') {
    throw new AppError('The payment gateway is not available. No escrow was funded.', HTTP_STATUS.SERVICE_UNAVAILABLE);
  }
};

const orderMatches = (remote, attempt, project, user) => {
  if (!remote) return false;
  if (remote.currency !== 'INR' || Number(remote.amount) !== attempt.amountPaise) return false;
  if (remote.receipt && String(remote.receipt) !== attempt.merchantOrderId) return false;
  const notes = remote.notes || {};
  if (notes.project_id && String(notes.project_id) !== String(project._id)) return false;
  if (notes.customer_id && String(notes.customer_id) !== String(user._id)) return false;
  return true;
};

const capturedPayment = (payments, attempt) =>
  payments.find((payment) =>
    payment?.status === 'captured'
    && payment?.currency === 'INR'
    && Number(payment.amount) === attempt.amountPaise
    && String(payment.order_id || '') === String(attempt.razorpayOrderId)
    && payment.id);

const checkoutPayload = (attempt) => {
  const target = selectRazorpayTarget(env);
  return {
    orderId: attempt.merchantOrderId,
    razorpayOrderId: attempt.razorpayOrderId,
    keyId: target.keyId,
    amount: attempt.amountPaise,
    currency: 'INR',
    mode: target.mode,
    alreadyFunded: false,
  };
};

const rememberOrder = async (attempt, remote) => {
  if (remote?.id) attempt.razorpayOrderId = String(remote.id);
  attempt.razorpayMode = env.RAZORPAY_MODE;
  await attempt.save();
  await Project.updateOne({ _id: attempt.projectId }, { $set: { gatewayOrderId: attempt.merchantOrderId } });
};

const termsStillMatch = async (attempt, project) => {
  const fundedHere = await Transaction.findOne({
    projectId: project._id,
    type: 'escrow_fund',
    gatewayOrderId: attempt.merchantOrderId,
  });
  if (fundedHere) return true;
  if (String(project.customerId) !== String(attempt.customerId)) return false;
  const escrow = await Escrow.findOne({ projectId: project._id });
  const unfinishedFunding = escrow
    && escrow.fundingFinalized === false
    && escrow.status === 'locked'
    && String(escrow.customerId) === String(attempt.customerId)
    && rupeesToPaise(escrow.amount) === attempt.fixedPricePaise;
  if (unfinishedFunding) {
    const otherFund = await Transaction.findOne({
      projectId: project._id,
      type: 'escrow_fund',
      gatewayOrderId: { $ne: attempt.merchantOrderId },
    });
    if (!otherFund) return true;
  }
  if (chargePaise(project.fixedPrice) !== attempt.amountPaise) return false;
  if (project.status !== 'agreement_pending') return false;
  return !escrow;
};

const mapRefundStatus = (status) => {
  const value = String(status || '').toLowerCase();
  if (value === 'processed') return 'success';
  if (value === 'failed') return 'failed';
  if (value === 'pending') return 'pending';
  return null;
};

export const syncRazorpayRefundRecord = async (refund, paymentId) => {
  let remote = null;
  if (refund.razorpayRefundId) {
    try {
      remote = await fetchRazorpayRefund(refund.razorpayRefundId);
    } catch (error) {
      if (!(error instanceof RazorpayRequestError) || error.status !== 404) throw gatewayFailure(error);
    }
  }
  if (!remote) {
    try {
      remote = await createRazorpayRefund(paymentId, {
        amount: refund.amountPaise,
        currency: 'INR',
        receipt: refund.merchantRefundId,
        speed: 'normal',
        notes: { kind: refund.kind, order: refund.merchantOrderId },
      });
    } catch (error) {
      if (isDuplicateReceiptError(error)) {
        refund.gatewayStatus = 'pending';
        refund.providerStatus = 'duplicate_receipt';
        await refund.save();
        return refund;
      }
      if (error instanceof RazorpayRequestError && error.status >= 400 && error.status < 500 && error.status !== 404) {
        refund.gatewayStatus = 'failed';
        refund.providerStatus = error.code || 'rejected';
        await refund.save();
        throw new AppError('Razorpay rejected the refund. The escrow ledger was not changed.', HTTP_STATUS.BAD_GATEWAY);
      }
      throw gatewayFailure(error);
    }
  }
  if (remote?.id) refund.razorpayRefundId = String(remote.id);
  const paid = remote?.amount === undefined || remote?.amount === null ? null : Number(remote.amount);
  const amountOk = Number.isSafeInteger(paid) && paid === refund.amountPaise;
  if (remote?.currency && String(remote.currency).toUpperCase() !== 'INR') {
    await refund.save();
    throw new AppError('Razorpay refund currency is not INR. The ledger was not changed.', HTTP_STATUS.CONFLICT);
  }
  const mapped = mapRefundStatus(remote?.status);
  if ((paid !== null && !amountOk) || (mapped === 'success' && !amountOk)) {
    refund.providerStatus = paid === null ? 'amount_missing' : 'amount_mismatch';
    refund.gatewayStatus = 'pending';
    await refund.save();
    throw new AppError(
      `Razorpay refund amount did not match the project price. ${FEE_NOTE} The ledger was not changed.`,
      HTTP_STATUS.CONFLICT,
    );
  }
  refund.providerStatus = String(remote?.status || '');
  refund.gatewayStatus = mapped || 'pending';
  await refund.save();
  return refund;
};

const reconcileCollectedPayment = async (attempt, payment) => {
  attempt.razorpayPaymentId = String(payment.id);
  if (attempt.state !== 'reconciled') attempt.state = 'reconciliation_required';
  await attempt.save();
  const refundPaise = attempt.fixedPricePaise;
  if (refundPaise == null || refundPaise < 100) {
    return {
      funded: false,
      status: 'reconciliation_required',
      refundStatus: 'unavailable',
      alreadyProcessed: false,
      message: `Payment was collected but the project amount cannot be refunded automatically. Escrow was not funded. ${FEE_NOTE}`,
    };
  }
  let refund = await GatewayRefund.findOne({
    projectId: attempt.projectId,
    kind: 'reconcile',
    merchantOrderId: attempt.merchantOrderId,
  }).sort({ createdAt: -1 });
  if (!refund) {
    const merchantRefundId = newMerchantRefundId();
    try {
      refund = await GatewayRefund.create({
        projectId: attempt.projectId,
        kind: 'reconcile',
        gateway: 'razorpay',
        merchantOrderId: attempt.merchantOrderId,
        merchantRefundId,
        idempotencyKey: merchantRefundId,
        amountPaise: refundPaise,
        gatewayStatus: 'pending',
        ledgerApplied: false,
      });
    } catch (error) {
      if (error.code !== 11000) throw error;
      refund = await GatewayRefund.findOne({
        projectId: attempt.projectId,
        kind: 'reconcile',
        merchantOrderId: attempt.merchantOrderId,
        gatewayStatus: { $in: ['pending', 'success'] },
      });
    }
  }
  if (!refund) {
    throw new AppError('Could not record the reconciliation refund. Escrow was not funded.', HTTP_STATUS.CONFLICT);
  }
  const alreadySuccessful = refund.gatewayStatus === 'success';
  const synced = await syncRazorpayRefundRecord(refund, payment.id);
  if (synced.gatewayStatus === 'success') {
    attempt.state = 'reconciled';
    await attempt.save();
    return {
      funded: false,
      status: 'reconciled',
      refundStatus: 'success',
      alreadyProcessed: alreadySuccessful,
      message: `Payment for the previous project price was refunded for that project amount. Escrow was not funded. ${FEE_NOTE}`,
    };
  }
  if (synced.gatewayStatus === 'failed') {
    return {
      funded: false,
      status: 'reconciliation_required',
      refundStatus: 'failed',
      alreadyProcessed: false,
      message: `Payment was collected for a project that changed. Razorpay did not complete the refund. Escrow was not funded. ${FEE_NOTE}`,
    };
  }
  return {
    funded: false,
    status: 'reconciliation_required',
    refundStatus: 'pending',
    alreadyProcessed: false,
    message: `A refund of the project amount is pending at Razorpay. Escrow was not funded. ${FEE_NOTE}`,
  };
};

export const confirmRazorpayAttempt = async (attempt, project, user) => {
  if (attempt.razorpayMode && attempt.razorpayMode !== env.RAZORPAY_MODE) {
    throw new AppError('This payment was started in a different Razorpay mode. No escrow was funded.', HTTP_STATUS.CONFLICT);
  }
  if (!attempt.razorpayOrderId) {
    return {
      funded: false,
      status: 'create_uncertain',
      alreadyProcessed: false,
      message: 'The previous payment start did not finish. No second order was created and escrow was not funded.',
    };
  }
  let remote;
  let payments;
  try {
    remote = await fetchRazorpayOrder(attempt.razorpayOrderId);
    payments = await fetchRazorpayOrderPayments(attempt.razorpayOrderId);
  } catch (error) {
    throw gatewayFailure(error);
  }
  if (String(remote?.id || '') !== String(attempt.razorpayOrderId)) {
    throw new AppError('Payment order does not match this project.', HTTP_STATUS.CONFLICT);
  }
  if (!orderMatches(remote, attempt, project, user)) {
    throw new AppError('Payment amount, currency, or project association does not match.', HTTP_STATUS.CONFLICT);
  }
  const payment = capturedPayment(payments, attempt);
  if (!payment) {
    const failedOnly = payments.length > 0 && payments.every((item) => item?.status === 'failed');
    return { funded: false, status: failedOnly ? 'failed' : 'pending', alreadyProcessed: false };
  }
  if (await termsStillMatch(attempt, project)) {
    const otherFund = await Transaction.findOne({
      projectId: project._id,
      type: 'escrow_fund',
      gatewayOrderId: { $ne: attempt.merchantOrderId },
    });
    if (otherFund) {
      return reconcileCollectedPayment(attempt, payment);
    }
    const locked = await lockEscrow({
      projectId: project._id,
      customerId: project.customerId,
      providerId: project.providerId,
      paymentGateway: 'razorpay',
      gatewayTransactionId: String(payment.id),
      gatewayOrderId: attempt.merchantOrderId,
    });
    if (attempt.state !== 'paid') {
      attempt.state = 'paid';
      attempt.razorpayPaymentId = String(payment.id);
      await attempt.save();
    }
    await Project.updateOne({ _id: project._id }, { $set: { gatewayOrderId: attempt.merchantOrderId } });
    return {
      funded: true,
      status: 'paid',
      alreadyProcessed: Boolean(locked.alreadyProcessed),
      escrowStatus: locked.escrow?.status ?? 'locked',
      projectStatus: locked.project?.status ?? 'in_progress',
    };
  }
  return reconcileCollectedPayment(attempt, payment);
};

const claimOrderCreate = async (attempt) => {
  const claimed = await GatewayOrder.updateOne(
    {
      _id: attempt._id,
      state: 'open',
      $or: [
        { razorpayOrderId: { $exists: false } },
        { razorpayOrderId: null },
        { razorpayOrderId: '' },
      ],
    },
    { $set: { state: 'create_uncertain' } },
  );
  return claimed.modifiedCount === 1;
};

const placeRemoteOrder = async (attempt, project, user) => {
  const claimed = await claimOrderCreate(attempt);
  if (!claimed) {
    const fresh = await GatewayOrder.findById(attempt._id);
    if (fresh?.razorpayOrderId && fresh.state === 'open') {
      attempt.razorpayOrderId = fresh.razorpayOrderId;
      attempt.state = fresh.state;
      return null;
    }
    throw new AppError(
      'A previous payment start did not finish. No second order was created and escrow was not funded.',
      HTTP_STATUS.CONFLICT,
    );
  }
  attempt.state = 'create_uncertain';
  let remote;
  try {
    remote = await createRazorpayOrder({
      amount: attempt.amountPaise,
      currency: 'INR',
      receipt: attempt.merchantOrderId,
      notes: {
        project_id: String(project._id),
        customer_id: String(user._id),
      },
      payment: {
        capture: 'automatic',
        capture_options: {
          automatic_expiry_period: 12,
          manual_expiry_period: 7200,
          refund_speed: 'normal',
        },
      },
    });
  } catch (error) {
    const lost = error instanceof RazorpayRequestError && (error.status === 504 || error.status === 502 || error.status === 429);
    if (isDuplicateReceiptError(error) || lost) {
      throw new AppError(
        'A previous payment start did not finish. No second order was created and escrow was not funded.',
        HTTP_STATUS.CONFLICT,
      );
    }
    if (error instanceof RazorpayRequestError && error.status >= 400 && error.status < 500) {
      attempt.state = 'open';
      await attempt.save();
    }
    throw error;
  }
  if (!remote?.id || Number(remote.amount) !== attempt.amountPaise || remote.currency !== 'INR') {
    attempt.state = 'closed';
    await attempt.save();
    throw new AppError('The payment provider returned an unexpected order. No escrow was funded.', HTTP_STATUS.BAD_GATEWAY);
  }
  attempt.state = 'open';
  attempt.markModified('state');
  await rememberOrder(attempt, remote);
  return remote;
};

export const createRazorpayCheckout = async (userId, projectId) => {
  assertPaymentsOpen();
  const project = await Project.findById(projectId);
  if (!project) throw new AppError('Project not found', HTTP_STATUS.NOT_FOUND);
  if (String(project.customerId) !== String(userId)) {
    throw new AppError('You cannot fund this project', HTTP_STATUS.FORBIDDEN);
  }
  const user = await User.findById(userId);
  if (!user) throw new AppError('User not found', HTTP_STATUS.NOT_FOUND);
  if (!indianMobile(user)) {
    throw new AppError(
      'Add a valid Indian mobile number on your profile before paying. No order was created and escrow was not funded.',
      HTTP_STATUS.BAD_REQUEST,
    );
  }
  const amountPaise = chargePaise(project.fixedPrice);
  if (amountPaise === null || !Number.isSafeInteger(amountPaise) || amountPaise < 100) {
    throw new AppError('Project price cannot be charged', HTTP_STATUS.BAD_REQUEST);
  }
  if (amountPaise > env.RAZORPAY_MAX_ORDER_PAISE) {
    throw new AppError(
      'This project total is above the configured payment limit. No order was created and the amount was not reduced.',
      HTTP_STATUS.BAD_REQUEST,
    );
  }
  const fundable = project.status === 'agreement_pending';

  const uncertain = await GatewayOrder.findOne({
    projectId: project._id,
    gateway: 'razorpay',
    state: 'create_uncertain',
  });
  if (uncertain) {
    if (!uncertain.razorpayOrderId) {
      throw new AppError(
        'A previous payment start did not finish. No second order was created and escrow was not funded.',
        HTTP_STATUS.CONFLICT,
      );
    }
    const settled = await confirmRazorpayAttempt(uncertain, project, user);
    if (settled.funded || settled.status === 'reconciled' || settled.status === 'reconciliation_required') {
      return settled;
    }
    return checkoutPayload(uncertain);
  }

  const reconciling = await GatewayOrder.findOne({
    projectId: project._id,
    gateway: 'razorpay',
    state: 'reconciliation_required',
  });
  if (reconciling) {
    return confirmRazorpayAttempt(reconciling, project, user);
  }

  let attempt = await GatewayOrder.findOne({
    projectId: project._id,
    gateway: 'razorpay',
    state: 'open',
  });
  if (attempt && (!fundable || attempt.amountPaise !== amountPaise || attempt.razorpayMode !== env.RAZORPAY_MODE)) {
    if (attempt.razorpayOrderId) {
      try {
        const remote = await fetchRazorpayOrder(attempt.razorpayOrderId);
        const payments = await fetchRazorpayOrderPayments(attempt.razorpayOrderId);
        if (remote?.status === 'paid' || capturedPayment(payments, attempt)) {
          return confirmRazorpayAttempt(attempt, project, user);
        }
      } catch (error) {
        if (!(error instanceof RazorpayRequestError)) throw gatewayFailure(error);
      }
    }
    attempt.state = 'closed';
    await attempt.save();
    attempt = null;
  }
  if (!fundable) {
    throw new AppError('Project cannot be funded in its current state', HTTP_STATUS.BAD_REQUEST);
  }
  if (attempt?.razorpayOrderId) {
    let remote;
    try {
      remote = await fetchRazorpayOrder(attempt.razorpayOrderId);
    } catch (error) {
      throw gatewayFailure(error);
    }
    if (remote?.status === 'paid' || remote?.status === 'attempted') {
      const settled = await confirmRazorpayAttempt(attempt, project, user);
      if (settled.funded || settled.status === 'reconciled' || settled.status === 'reconciliation_required') {
        return settled;
      }
      if (remote.status === 'attempted' && settled.status === 'failed') {
        attempt.state = 'closed';
        await attempt.save();
        attempt = null;
      } else if (remote.status === 'attempted') {
        return settled;
      }
    } else if (remote?.status === 'created' && orderMatches(remote, attempt, project, user)) {
      return checkoutPayload(attempt);
    } else {
      attempt.state = 'closed';
      await attempt.save();
      attempt = null;
    }
  }
  if (attempt && !attempt.razorpayOrderId) {
    attempt.state = 'create_uncertain';
    await attempt.save();
    throw new AppError(
      'A previous payment start did not finish. No second order was created and escrow was not funded.',
      HTTP_STATUS.CONFLICT,
    );
  }
  if (!attempt) {
    const merchantOrderId = newMerchantOrderId(project._id);
    try {
      attempt = await GatewayOrder.create({
        projectId: project._id,
        customerId: user._id,
        gateway: 'razorpay',
        razorpayMode: env.RAZORPAY_MODE,
        merchantOrderId,
        idempotencyKey: merchantOrderId,
        fixedPricePaise: rupeesToPaise(project.fixedPrice),
        platformFeePaise: rupeesToPaise(CUSTOMER_PLATFORM_FEE),
        amountPaise,
        currency: 'INR',
        state: 'open',
      });
    } catch (error) {
      if (error.code === 11000) {
        attempt = await GatewayOrder.findOne({ projectId: project._id, gateway: 'razorpay', state: 'open' });
      } else {
        throw error;
      }
    }
  }
  if (!attempt) {
    throw new AppError('Could not start the payment. No escrow was funded.', HTTP_STATUS.CONFLICT);
  }
  if (attempt.razorpayOrderId) return checkoutPayload(attempt);
  try {
    await placeRemoteOrder(attempt, project, user);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw gatewayFailure(error);
  }
  return checkoutPayload(attempt);
};

const claimReceipt = async (dedupeKey) => {
  try {
    return { receipt: await WebhookReceipt.create({ dedupeKey, state: 'processing' }), duplicate: false };
  } catch (error) {
    if (error.code !== 11000) throw error;
    return { receipt: await WebhookReceipt.findOne({ dedupeKey }), duplicate: true };
  }
};

const reclaimReceipt = async (receipt) => {
  if (!receipt) return { proceed: false, statusCode: HTTP_STATUS.INTERNAL_SERVER_ERROR };
  if (receipt.state === 'done') return { proceed: false, statusCode: HTTP_STATUS.OK };
  const updatedAtMs = receipt.updatedAt ? new Date(receipt.updatedAt).getTime() : 0;
  const stale = receipt.state === 'processing' && Date.now() - updatedAtMs >= WEBHOOK_PROCESSING_STALE_MS;
  if (!stale && receipt.state !== 'failed') return { proceed: false, statusCode: HTTP_STATUS.INTERNAL_SERVER_ERROR };
  const claimed = await WebhookReceipt.updateOne(
    { _id: receipt._id, state: receipt.state, updatedAt: receipt.updatedAt },
    { $set: { state: 'processing', outcome: '' } },
  );
  if (claimed.modifiedCount !== 1) return { proceed: false, statusCode: HTTP_STATUS.INTERNAL_SERVER_ERROR };
  receipt.state = 'processing';
  return { proceed: true };
};

const finishReceipt = async (receipt, state, outcome, extra = {}) => {
  receipt.state = state;
  receipt.outcome = outcome;
  if (extra.eventType) receipt.eventType = String(extra.eventType).slice(0, 80);
  if (extra.merchantOrderId) receipt.merchantOrderId = String(extra.merchantOrderId).slice(0, 45);
  await receipt.save();
};

export const handleRazorpayWebhook = async ({ rawBody, signature, eventId }) => {
  if (!env.PAYMENTS_ENABLED || !verifyRazorpayWebhookSignature(rawBody, signature)) {
    return { statusCode: HTTP_STATUS.BAD_REQUEST };
  }
  let event;
  try {
    event = JSON.parse(Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : String(rawBody));
  } catch {
    return { statusCode: HTTP_STATUS.BAD_REQUEST };
  }
  const dedupeKey = eventId
    ? `rzp:${eventId}`
    : `rzpsig:${crypto.createHash('sha256').update(String(signature)).digest('hex')}`;
  const { receipt, duplicate } = await claimReceipt(dedupeKey);
  if (!receipt) return { statusCode: HTTP_STATUS.INTERNAL_SERVER_ERROR };
  if (duplicate) {
    const reclaimed = await reclaimReceipt(receipt);
    if (!reclaimed.proceed) return { statusCode: reclaimed.statusCode };
  }
  const eventType = String(event?.event || '');
  const paymentEntity = event?.payload?.payment?.entity || null;
  const refundEntity = event?.payload?.refund?.entity || null;
  const orderEntity = event?.payload?.order?.entity || null;
  const razorpayOrderId = String(paymentEntity?.order_id || orderEntity?.id || '');
  try {
    if (eventType === 'refund.processed' || eventType === 'refund.failed') {
      const merchantRefundId = refundEntity?.receipt ? String(refundEntity.receipt) : '';
      const refund = merchantRefundId
        ? await GatewayRefund.findOne({ merchantRefundId, gateway: 'razorpay' })
        : null;
      if (!refund) {
        await finishReceipt(receipt, 'done', 'unknown_refund', { eventType });
        return { statusCode: HTTP_STATUS.OK };
      }
      const attempt = await GatewayOrder.findOne({ merchantOrderId: refund.merchantOrderId, gateway: 'razorpay' });
      if (!attempt?.razorpayPaymentId && !paymentEntity?.id && !refundEntity?.payment_id) {
        await finishReceipt(receipt, 'failed', 'refund_missing_payment', { eventType, merchantOrderId: refund.merchantOrderId });
        return { statusCode: HTTP_STATUS.INTERNAL_SERVER_ERROR };
      }
      if (refundEntity?.id) refund.razorpayRefundId = String(refundEntity.id);
      const synced = await syncRazorpayRefundRecord(refund, attempt?.razorpayPaymentId || refundEntity?.payment_id);
      if (synced.gatewayStatus === 'success' && (refund.kind === 'full' || refund.kind === 'reconcile')) {
        if (refund.kind === 'full') await applyVerifiedGatewayRefund(synced);
        else if (attempt && attempt.state !== 'paid' && attempt.state !== 'reconciled') {
          const fundedHere = await Transaction.findOne({
            projectId: attempt.projectId,
            type: 'escrow_fund',
            gatewayOrderId: attempt.merchantOrderId,
          });
          if (!fundedHere) {
            attempt.state = 'reconciled';
            await attempt.save();
          }
        }
      }
      if (eventType === 'refund.failed' && attempt?.state === 'paid') {
        await finishReceipt(receipt, 'done', 'ignored_late_failure', { eventType, merchantOrderId: refund.merchantOrderId });
        return { statusCode: HTTP_STATUS.OK };
      }
      await finishReceipt(receipt, synced.gatewayStatus === 'pending' ? 'failed' : 'done', synced.gatewayStatus, {
        eventType,
        merchantOrderId: refund.merchantOrderId,
      });
      return { statusCode: synced.gatewayStatus === 'pending' ? HTTP_STATUS.INTERNAL_SERVER_ERROR : HTTP_STATUS.OK };
    }
    if (eventType !== 'payment.captured' && eventType !== 'order.paid') {
      await finishReceipt(receipt, 'done', 'ignored', { eventType, merchantOrderId: razorpayOrderId });
      return { statusCode: HTTP_STATUS.OK };
    }
    const attempt = razorpayOrderId
      ? await GatewayOrder.findOne({ razorpayOrderId, gateway: 'razorpay' })
      : null;
    if (!attempt) {
      await finishReceipt(receipt, 'done', 'unknown_order', { eventType });
      return { statusCode: HTTP_STATUS.OK };
    }
    if (attempt.state === 'paid' || attempt.state === 'reconciled') {
      await finishReceipt(receipt, 'done', 'already_settled', { eventType, merchantOrderId: attempt.merchantOrderId });
      return { statusCode: HTTP_STATUS.OK };
    }
    const project = await Project.findById(attempt.projectId);
    const user = await User.findById(attempt.customerId);
    if (!project || !user) {
      await finishReceipt(receipt, 'failed', 'missing_project', { eventType, merchantOrderId: attempt.merchantOrderId });
      return { statusCode: HTTP_STATUS.INTERNAL_SERVER_ERROR };
    }
    const result = await confirmRazorpayAttempt(attempt, project, user);
    if (!result.funded && (result.status === 'pending' || result.refundStatus === 'pending')) {
      await finishReceipt(receipt, 'failed', result.refundStatus || 'not_paid_yet', { eventType, merchantOrderId: attempt.merchantOrderId });
      return { statusCode: HTTP_STATUS.INTERNAL_SERVER_ERROR };
    }
    await finishReceipt(receipt, 'done', result.funded ? 'funded' : (result.status || 'not_funded'), {
      eventType,
      merchantOrderId: attempt.merchantOrderId,
    });
    return { statusCode: HTTP_STATUS.OK };
  } catch (error) {
    const retryable = !(error instanceof AppError) || error.statusCode >= 500;
    await finishReceipt(receipt, retryable ? 'failed' : 'done', retryable ? 'retry' : 'rejected', { eventType });
    console.error(retryable ? 'razorpay_webhook_retry' : 'razorpay_webhook_rejected');
    return { statusCode: retryable ? HTTP_STATUS.INTERNAL_SERVER_ERROR : HTTP_STATUS.OK };
  }
};

export const verifyRazorpayCheckout = async (userId, body) => {
  assertPaymentsOpen();
  const project = await Project.findById(body.projectId);
  if (!project) throw new AppError('Project not found', HTTP_STATUS.NOT_FOUND);
  if (String(project.customerId) !== String(userId)) {
    throw new AppError('You cannot verify this project', HTTP_STATUS.FORBIDDEN);
  }
  const user = await User.findById(userId);
  if (!user) throw new AppError('User not found', HTTP_STATUS.NOT_FOUND);
  const attempt = await GatewayOrder.findOne({
    projectId: project._id,
    gateway: 'razorpay',
    state: { $in: ['reconciliation_required', 'create_uncertain'] },
  }) || await GatewayOrder.findOne({
    projectId: project._id,
    gateway: 'razorpay',
    state: { $in: ['open', 'paid'] },
  }).sort({ createdAt: -1 });
  if (!attempt) {
    const reconciled = await GatewayOrder.findOne({ projectId: project._id, gateway: 'razorpay', state: 'reconciled' });
    if (reconciled) {
      return {
        funded: false,
        status: 'reconciled',
        refundStatus: 'success',
        alreadyProcessed: true,
        message: `Payment for the previous project price was refunded for that project amount. Escrow was not funded. ${FEE_NOTE}`,
      };
    }
    throw new AppError('No Razorpay order is associated with this project. Project status alone is not payment.', HTTP_STATUS.CONFLICT);
  }
  if (String(attempt.customerId) !== String(user._id)) {
    throw new AppError('Payment order does not belong to this customer.', HTTP_STATUS.CONFLICT);
  }
  if (body.razorpayPaymentId || body.razorpaySignature) {
    if (!attempt.razorpayOrderId || !body.razorpayPaymentId || !body.razorpaySignature) {
      throw new AppError('Payment confirmation is incomplete. Escrow was not funded.', HTTP_STATUS.BAD_REQUEST);
    }
    if (body.razorpayOrderId && body.razorpayOrderId !== attempt.razorpayOrderId) {
      throw new AppError('Payment order does not match this project.', HTTP_STATUS.CONFLICT);
    }
    const valid = verifyRazorpayCheckoutSignature(attempt.razorpayOrderId, body.razorpayPaymentId, body.razorpaySignature);
    if (!valid) {
      throw new AppError('Payment signature is not valid. Escrow was not funded.', HTTP_STATUS.BAD_REQUEST);
    }
  }
  return confirmRazorpayAttempt(attempt, project, user);
};
