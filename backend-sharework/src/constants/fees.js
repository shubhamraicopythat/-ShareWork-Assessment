import { env } from '../config/env.js';

let override = null;

/** Flat platform fee charged to the customer on every escrow funding (INR). */
export const CUSTOMER_PLATFORM_FEE = 99;

export const applyFeePercents = (feePercent, gstPercent) => {
  override = {
    feePercent: Number(feePercent),
    gstPercent: Number(gstPercent),
  };
};

export const getFeePercents = () =>
  override ?? {
    feePercent: env.PLATFORM_FEE_PERCENT,
    gstPercent: env.GST_ON_FEE_PERCENT,
  };
