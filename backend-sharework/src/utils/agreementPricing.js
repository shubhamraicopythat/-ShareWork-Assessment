/**
 * Agreement add-on pricing rules. Pure helpers shared by the agreement and add-on services
 * so the agreement total, the chat card, and the created project always agree.
 */

/** Approved add-ons only: requested/rejected/withdrawn rows never move money. */
export const approvedAddons = (addons = []) =>
  (addons ?? []).filter((item) => item.status === 'approved');

export const addonLineTotal = (addon) => {
  const price = Number(addon?.price ?? 0);
  const quantity = Number(addon?.quantity ?? 1);
  if (!Number.isFinite(price) || !Number.isFinite(quantity)) {
    return 0;
  }
  return Math.max(0, price) * Math.max(1, quantity);
};

export const addonTotal = (addons = []) =>
  approvedAddons(addons).reduce((sum, item) => sum + addonLineTotal(item), 0);

/** Total charged for an agreement: base price plus approved add-ons. */
export const agreementTotalPrice = (agreementData) => {
  const basePrice = Number(agreementData?.fixedPrice ?? 0) || 0;
  return basePrice + addonTotal(agreementData?.addons ?? []);
};

export const hasPendingAddonRequests = (agreementData) =>
  (agreementData?.addons ?? []).some((item) => item.status === 'requested');

/** Add-on rows copied onto the project on agreement approval. */
export const projectAddonSnapshot = (addons = []) =>
  approvedAddons(addons).map((item) => ({
    kind: item.kind ?? 'catalog',
    name: item.name,
    description: item.description ?? '',
    price: Number(item.price ?? 0),
    priceUnit: item.priceUnit ?? 'one-time',
    quantity: Number(item.quantity ?? 1),
  }));

/** Recompute and store addonTotal/totalPrice on an agreement subdocument. */
export const applyAgreementTotals = (agreementData) => {
  agreementData.addonTotal = addonTotal(agreementData.addons ?? []);
  agreementData.totalPrice = agreementTotalPrice(agreementData);
  return agreementData;
};
