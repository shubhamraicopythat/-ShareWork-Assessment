import crypto from 'node:crypto';

export const newMerchantOrderId = (projectId) => {
  const tail = String(projectId).replace(/[^a-zA-Z0-9]/g, '').slice(-8);
  return `sw${tail}${crypto.randomBytes(6).toString('hex')}`;
};

export const newMerchantRefundId = () => `rf${crypto.randomBytes(12).toString('hex')}`;
