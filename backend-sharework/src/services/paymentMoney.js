import { CUSTOMER_PLATFORM_FEE } from '../constants/fees.js';

export const rupeesToPaise = (rupees) => {
  const value = Number(rupees);
  if (!Number.isFinite(value)) {
    return null;
  }
  const [whole, frac = '00'] = value.toFixed(2).split('.');
  const sign = value < 0 ? -1 : 1;
  return sign * (Math.abs(Number(whole)) * 100 + Number(frac));
};

export const chargePaise = (fixedPrice) => {
  const pricePaise = rupeesToPaise(fixedPrice);
  const feePaise = rupeesToPaise(CUSTOMER_PLATFORM_FEE);
  if (pricePaise === null || feePaise === null || pricePaise < 0) {
    return null;
  }
  return pricePaise + feePaise;
};
