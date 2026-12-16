import Conversation from '../models/Conversation.js';
import Dispute from '../models/Dispute.js';
import CustomerProfile from '../models/CustomerProfile.js';
import Escrow from '../models/Escrow.js';
import GatewayOrder from '../models/GatewayOrder.js';
import GatewayRefund from '../models/GatewayRefund.js';
import Project from '../models/Project.js';
import ProviderProfile from '../models/ProviderProfile.js';
import Transaction from '../models/Transaction.js';
import { getFeePercents } from '../constants/fees.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { emitToConversation } from '../config/socketRegistry.js';
import { AppError } from '../utils/AppError.js';
import { newMerchantRefundId } from './merchantIds.js';
import { notifyUsers } from './notification.service.js';
import { rupeesToPaise } from './paymentMoney.js';

export const PROJECT_SOCKET_EVENTS = Object.freeze([
  'escrow_funded',
  'deliverable_submitted',
  'payment_released',
]);

export const calculateFee = (amount) => {
  const { feePercent, gstPercent } = getFeePercents();
  const fee = Math.round((Number(amount) * feePercent) / 100);
  const gst = Math.round((fee * gstPercent) / 100);
  const net = Number(amount) - fee - gst;
  return { fee, gst, net, feePercent, gstPercent };
};

const finalizeFunding = async (project, escrow, { paymentGateway, gatewayTransactionId, gatewayOrderId }) => {
  const lockedAmount = Number(escrow.amount);
  const { fee, gst, net, feePercent, gstPercent } = calculateFee(lockedAmount);
  if (project.status !== 'in_progress' || project.escrow?.status !== 'locked') {
    project.escrow = {
      amount: lockedAmount,
      fee,
      gst,
      net,
      feePercent,
      gstPercent,
      status: 'locked',
      fundedAt: project.escrow?.fundedAt ?? new Date(),
    };
    project.status = 'in_progress';
    await project.save();
  }

  const fundTx = await Transaction.findOne({ projectId: project._id, type: 'escrow_fund' });
  if (!fundTx) {
    const fundRecord = {
      projectId: project._id,
      userId: project.customerId,
      type: 'escrow_fund',
      amount: lockedAmount,
      fee,
      gst,
      netAmount: lockedAmount,
      status: 'completed',
      escrowStatus: 'locked',
    };
    if (paymentGateway) fundRecord.paymentGateway = paymentGateway;
    if (gatewayTransactionId) fundRecord.gatewayTransactionId = gatewayTransactionId;
    if (gatewayOrderId) fundRecord.gatewayOrderId = gatewayOrderId;
    await Transaction.create(fundRecord);
  }

  await Conversation.updateOne(
    { _id: project.conversationId },
    { $set: { escrowStatus: 'locked' } },
  );

  const counters = await Escrow.updateOne(
    { _id: escrow._id, countersApplied: { $ne: true } },
    { $set: { countersApplied: true } },
  );
  if (counters.modifiedCount === 1) {
    await CustomerProfile.findOneAndUpdate(
      { userId: project.customerId },
      { $inc: { totalSpent: lockedAmount, projectsCount: 1 } },
    );
  }

  const notices = await Escrow.updateOne(
    { _id: escrow._id, fundingFinalized: false },
    { $set: { fundingFinalized: true } },
  );
  if (notices.modifiedCount === 1) {
    emitToConversation(project.conversationId, 'escrow_funded', {
      projectId: String(project._id),
      amount: lockedAmount,
    });
    await notifyUsers([project.customerId, project.providerId], {
      type: 'escrow',
      title: 'Escrow funded',
      message: `Escrow of ₹${lockedAmount} is locked.`,
      link: `/projects/${project._id}`,
    });
    return false;
  }
  return true;
};

export const lockEscrow = async ({
  projectId,
  customerId,
  providerId,
  gatewayTransactionId,
  gatewayOrderId,
  paymentGateway,
}) => {
  const project = await Project.findById(projectId);

  if (!project) {
    throw new AppError('Project not found', HTTP_STATUS.NOT_FOUND);
  }

  let escrow = await Escrow.findOne({ projectId });
  if (escrow && escrow.fundingFinalized !== false) {
    return { escrow, project, alreadyProcessed: true };
  }

  if (!escrow) {
    if (project.status !== 'agreement_pending') {
      throw new AppError('Project cannot be funded in its current state', HTTP_STATUS.BAD_REQUEST);
    }
    const { fee, gst, net } = calculateFee(project.fixedPrice);
    try {
      escrow = await Escrow.create({
        projectId,
        customerId: customerId ?? project.customerId,
        providerId: providerId ?? project.providerId,
        amount: project.fixedPrice,
        fee,
        gst,
        net,
        status: 'locked',
        lockedAt: new Date(),
        fundingFinalized: false,
        countersApplied: false,
      });
    } catch (error) {
      if (error.code !== 11000) {
        throw error;
      }
      escrow = await Escrow.findOne({ projectId });
      if (!escrow) {
        throw error;
      }
      if (escrow.fundingFinalized !== false) {
        return { escrow, project, alreadyProcessed: true };
      }
    }
  }

  const alreadyProcessed = await finalizeFunding(project, escrow, {
    paymentGateway,
    gatewayTransactionId,
    gatewayOrderId,
  });
  const freshProject = await Project.findById(projectId);
  return { escrow, project: freshProject ?? project, alreadyProcessed };
};

const claimSettlement = async (escrow, claim) => {
  const updated = await Escrow.updateOne(
    {
      _id: escrow._id,
      status: 'locked',
      settlementClaim: { $ne: claim === 'refund' ? 'release' : 'refund' },
    },
    { $set: { settlementClaim: claim } },
  );
  if (updated.matchedCount !== 1) {
    throw new AppError(
      'Escrow settlement is already claimed for a different outcome. The ledger was not changed.',
      HTTP_STATUS.CONFLICT,
    );
  }
  escrow.settlementClaim = claim;
};

const applyRelease = async (project, escrow, { title, message } = {}) => {
  const existingRelease = await Transaction.findOne({ projectId: project._id, type: 'escrow_release' });
  if (existingRelease) {
    return { escrow, project, alreadyProcessed: true };
  }
  if (escrow.settlementClaim === 'refund') {
    throw new AppError('A refund is already claimed for this escrow. It was not released.', HTTP_STATUS.CONFLICT);
  }
  await claimSettlement(escrow, 'release');

  const { fee, gst, net } = calculateFee(escrow.amount);

  await Transaction.create([
    {
      projectId: project._id,
      userId: escrow.providerId,
      type: 'escrow_release',
      amount: escrow.amount,
      fee,
      gst,
      netAmount: net,
      status: 'completed',
      escrowStatus: 'released',
    },
    {
      projectId: project._id,
      userId: escrow.providerId,
      type: 'fee',
      amount: fee,
      fee,
      gst: 0,
      netAmount: fee,
      status: 'completed',
    },
    {
      projectId: project._id,
      userId: escrow.providerId,
      type: 'gst',
      amount: gst,
      fee: 0,
      gst,
      netAmount: gst,
      status: 'completed',
    },
  ]);

  escrow.status = 'released';
  escrow.releaseAt = new Date();
  await escrow.save();

  if (!project.escrow) {
    project.escrow = {};
  }
  project.escrow.status = 'released';
  project.escrow.releasedAt = new Date();
  project.status = 'completed';
  project.completedAt = new Date();
  project.progress = 100;
  await project.save();

  await ProviderProfile.findOneAndUpdate(
    { userId: escrow.providerId },
    { $inc: { totalEarnings: net, completedProjects: 1 } },
  );

  await Conversation.updateOne(
    { _id: project.conversationId },
    { $set: { escrowStatus: 'released' } },
  );

  emitToConversation(project.conversationId, 'payment_released', {
    projectId: String(project._id),
    netAmount: net,
  });

  await notifyUsers([escrow.customerId, escrow.providerId], {
    type: 'payment',
    title: title ?? 'Payment released',
    message: message ?? `Escrow released. Provider net ₹${net}.`,
    link: `/projects/${project._id}`,
  });

  return { escrow, project, fee, gst, net, alreadyProcessed: false };
};

export const releaseEscrow = async (projectId) => {
  const project = await Project.findById(projectId);

  if (!project) {
    throw new AppError('Project not found', HTTP_STATUS.NOT_FOUND);
  }

  const escrow = await Escrow.findOne({ projectId });

  if (project.status === 'completed' && escrow?.status === 'released') {
    return { escrow, project, alreadyProcessed: true };
  }

  if (project.status === 'disputed') {
    throw new AppError('Project is under dispute', HTTP_STATUS.BAD_REQUEST);
  }

  if (project.status !== 'delivered') {
    throw new AppError('Project is not in delivered state', HTTP_STATUS.BAD_REQUEST);
  }

  if (!escrow || escrow.status !== 'locked') {
    throw new AppError('Escrow is not locked', HTTP_STATUS.BAD_REQUEST);
  }

  return applyRelease(project, escrow);
};

export const forceReleaseEscrow = async (projectId) => {
  const project = await Project.findById(projectId);

  if (!project) {
    throw new AppError('Project not found', HTTP_STATUS.NOT_FOUND);
  }

  const escrow = await Escrow.findOne({ projectId });

  if (project.status === 'completed' && escrow?.status === 'released') {
    return { escrow, project, alreadyProcessed: true };
  }

  if (!escrow) {
    throw new AppError('Escrow not found', HTTP_STATUS.NOT_FOUND);
  }

  if (escrow.status === 'released') {
    return { escrow, project, alreadyProcessed: true };
  }

  if (escrow.status !== 'locked') {
    throw new AppError('Escrow is not locked', HTTP_STATUS.BAD_REQUEST);
  }

  if (project.status === 'disputed' || escrow.settlementClaim === 'refund') {
    throw new AppError('Escrow cannot be released while a dispute or refund is open.', HTTP_STATUS.CONFLICT);
  }
  const openDispute = await Dispute.findOne({ projectId, status: { $in: ['open', 'in_review'] } });
  if (openDispute) {
    throw new AppError('Escrow cannot be released while a dispute is open.', HTTP_STATUS.CONFLICT);
  }
  const blockingRefund = await GatewayRefund.findOne({
    projectId,
    gatewayStatus: { $in: ['pending', 'success'] },
    ledgerApplied: { $ne: true },
  });
  if (blockingRefund) {
    throw new AppError('A refund is already recorded for this escrow. It was not released.', HTTP_STATUS.CONFLICT);
  }

  const released = await applyRelease(project, escrow, {
    title: 'Payment force-released',
    message: 'Admin force-released escrow to the provider.',
  });

  return released;
};

const findRefundByStatus = (projectId, kind, statuses) => GatewayRefund.findOne({
  projectId,
  kind,
  gatewayStatus: { $in: statuses },
}).sort({ createdAt: -1 });

const loadActiveRefund = async ({ project, kind, amountPaise, merchantOrderId, disputeId, gateway = 'razorpay' }) => {
  const active = await findRefundByStatus(project._id, kind, ['pending', 'success']);
  if (active) {
    return active;
  }
  const failed = await findRefundByStatus(project._id, kind, ['failed']);
  if (failed) {
    return failed;
  }
  try {
    const merchantRefundId = newMerchantRefundId();
    return await GatewayRefund.create({
      projectId: project._id,
      kind,
      gateway,
      merchantOrderId,
      merchantRefundId,
      idempotencyKey: merchantRefundId,
      amountPaise,
      gatewayStatus: 'pending',
      disputeId: disputeId || undefined,
      ledgerApplied: false,
    });
  } catch (error) {
    if (error.code !== 11000) {
      throw error;
    }
    return findRefundByStatus(project._id, kind, ['pending', 'success', 'failed']);
  }
};

export const authorizeReplacementRefund = async () => {
  throw new AppError(
    'Retry the existing Razorpay refund. A second refund id was not created.',
    HTTP_STATUS.CONFLICT,
  );
};

const applyFullRefund = async (project, escrow, refund) => {
  const existingRefund = await Transaction.findOne({ projectId: project._id, type: 'refund' });
  if (!existingRefund) {
    await Transaction.create({
      projectId: project._id,
      userId: escrow.customerId,
      type: 'refund',
      amount: escrow.amount,
      fee: 0,
      gst: 0,
      netAmount: escrow.amount,
      status: 'completed',
      paymentGateway: 'razorpay',
      gatewayTransactionId: refund.razorpayRefundId || undefined,
      gatewayOrderId: refund.merchantOrderId,
      merchantRefundId: refund.merchantRefundId,
      escrowStatus: 'refunded',
    });
    await CustomerProfile.findOneAndUpdate(
      { userId: escrow.customerId },
      { $inc: { totalSpent: -escrow.amount } },
    );
    await notifyUsers([escrow.customerId, escrow.providerId], {
      type: 'payment',
      title: 'Escrow refunded',
      message: `Escrow of ₹${escrow.amount} was refunded.`,
      link: `/projects/${project._id}`,
    });
  }
  escrow.status = 'refunded';
  if (refund.disputeId) {
    escrow.disputeId = refund.disputeId;
  }
  await escrow.save();
  project.status = 'cancelled';
  if (!project.escrow) {
    project.escrow = {};
  }
  project.escrow.status = 'refunded';
  await project.save();
  refund.ledgerApplied = true;
  await refund.save();
};

export const applyVerifiedGatewayRefund = async (refund) => {
  if (!refund || refund.gatewayStatus !== 'success' || refund.ledgerApplied || refund.kind === 'reconcile') {
    return { applied: false };
  }
  const project = await Project.findById(refund.projectId);
  const escrow = await Escrow.findOne({ projectId: refund.projectId });
  if (!project || !escrow || escrow.status !== 'locked') {
    return { applied: false };
  }
  if (refund.kind === 'full') {
    const expected = rupeesToPaise(escrow.amount);
    if (expected !== refund.amountPaise) {
      throw new AppError('Razorpay refund amount did not match the escrow refund. The ledger was not changed.', HTTP_STATUS.CONFLICT);
    }
    await applyFullRefund(project, escrow, refund);
    return { applied: true };
  }
  throw new AppError('Split refunds are not available. The ledger was not changed.', HTTP_STATUS.BAD_REQUEST);
};

export const splitEscrow = async () => {
  throw new AppError(
    'Split refunds are not available. Resolve with a full project refund or no refund.',
    HTTP_STATUS.BAD_REQUEST,
  );
};

const refundRazorpayEscrow = async (project, escrow, fundTx, disputeId) => {
  const order = fundTx?.gatewayOrderId
    ? await GatewayOrder.findOne({ merchantOrderId: fundTx.gatewayOrderId, gateway: 'razorpay' })
    : null;
  if (!order?.razorpayPaymentId) {
    throw new AppError(
      'This Razorpay payment has no stored order. Refund it in the Razorpay dashboard. The ledger was not changed.',
      HTTP_STATUS.CONFLICT,
    );
  }
  const refundPaise = rupeesToPaise(escrow.amount);
  if (refundPaise === null || refundPaise < 100 || refundPaise >= order.amountPaise) {
    throw new AppError(
      'The project refund must be the escrow amount and must not include the platform fee. The ledger was not changed.',
      HTTP_STATUS.BAD_REQUEST,
    );
  }
  const release = await Transaction.findOne({ projectId: project._id, type: 'escrow_release' });
  if (release || escrow.settlementClaim === 'release') {
    throw new AppError('Escrow was already released. It was not refunded.', HTTP_STATUS.CONFLICT);
  }
  await claimSettlement(escrow, 'refund');
  const refund = await loadActiveRefund({
    project,
    kind: 'full',
    amountPaise: refundPaise,
    merchantOrderId: order.merchantOrderId,
    disputeId,
    gateway: 'razorpay',
  });
  if (!refund || refund.amountPaise !== refundPaise) {
    throw new AppError('An existing refund does not match this escrow. The ledger was not changed.', HTTP_STATUS.CONFLICT);
  }
  const { syncRazorpayRefundRecord } = await import('./razorpayPayment.service.js');
  let synced;
  try {
    synced = await syncRazorpayRefundRecord(refund, order.razorpayPaymentId);
  } catch (error) {
    if (error?.statusCode === HTTP_STATUS.SERVICE_UNAVAILABLE) {
      throw new AppError(
        'The refund request did not finish. Escrow was not marked refunded. Retry this resolution to reconcile the same refund.',
        HTTP_STATUS.SERVICE_UNAVAILABLE,
      );
    }
    throw error;
  }
  if (synced.gatewayStatus === 'pending') {
    throw new AppError(
      'The refund is pending at Razorpay. Escrow was not marked refunded. Retry this resolution after Razorpay reports processed.',
      HTTP_STATUS.CONFLICT,
    );
  }
  if (synced.gatewayStatus === 'failed') {
    await Escrow.updateOne({ _id: escrow._id, settlementClaim: 'refund' }, { $unset: { settlementClaim: 1 } });
    throw new AppError('Razorpay did not complete the refund. The escrow ledger was not changed.', HTTP_STATUS.BAD_GATEWAY);
  }
  if (!synced.ledgerApplied) {
    await applyFullRefund(project, escrow, synced);
  }
  const freshEscrow = await Escrow.findById(escrow._id);
  const freshProject = await Project.findById(project._id);
  return { escrow: freshEscrow, project: freshProject, alreadyProcessed: false };
};

export const refundEscrow = async (projectId, { disputeId } = {}) => {
  const project = await Project.findById(projectId);

  if (!project) {
    throw new AppError('Project not found', HTTP_STATUS.NOT_FOUND);
  }

  const escrow = await Escrow.findOne({ projectId });
  const existingRefund = await Transaction.findOne({ projectId, type: 'refund' });

  if (escrow?.status === 'refunded' && existingRefund) {
    return { escrow, project, alreadyProcessed: true };
  }

  if (!escrow || escrow.status !== 'locked') {
    throw new AppError('Escrow is not eligible for refund', HTTP_STATUS.BAD_REQUEST);
  }

  if (existingRefund) {
    escrow.status = 'refunded';
    project.status = 'cancelled';
    if (!project.escrow) project.escrow = {};
    project.escrow.status = 'refunded';
    await escrow.save();
    await project.save();
    return { escrow, project, alreadyProcessed: true };
  }

  const openSplit = await GatewayRefund.findOne({
    projectId: project._id,
    kind: 'split',
    gatewayStatus: { $in: ['pending', 'success'] },
    ledgerApplied: { $ne: true },
  });
  if (openSplit) {
    throw new AppError(
      'A historical split refund is still unresolved. A new refund was not created.',
      HTTP_STATUS.CONFLICT,
    );
  }

  const fundTx = await Transaction.findOne({ projectId: project._id, type: 'escrow_fund' });
  if (fundTx?.paymentGateway === 'razorpay' && fundTx.gatewayOrderId) {
    return refundRazorpayEscrow(project, escrow, fundTx, disputeId);
  }
  if (fundTx?.paymentGateway === 'razorpay' || project.razorpayOrderId) {
    throw new AppError(
      'This Razorpay payment has no stored order. Refund it in the Razorpay dashboard. The ledger was not changed.',
      HTTP_STATUS.CONFLICT,
    );
  }
  throw new AppError('This escrow has no Razorpay payment to refund. The ledger was not changed.', HTTP_STATUS.CONFLICT);
};
