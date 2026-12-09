import { COLLECTIONS, normalizeData } from "./schema.js";

const stripLocalImage = ({ slipImageDataUrl, ...record }) => record;

export function toFirestoreCollections(input) {
  const data = normalizeData(input);
  const recurring = data.templates.filter(item => item.type !== "installment");
  const installments = data.templates.filter(item => item.type === "installment");
  const payments = [
    ...data.cardPayments.map(item => ({ ...stripLocalImage(item), paymentType: "credit-card" })),
    ...data.transferPayments.map(item => ({ ...stripLocalImage(item), paymentType: "transfer-slip" }))
  ];
  const categories = data.categories.map(name => ({
    id: encodeURIComponent(name.toLocaleLowerCase("th-TH")),
    name
  }));
  return {
    [COLLECTIONS.expenses]: data.entries,
    [COLLECTIONS.recurringTemplates]: recurring,
    [COLLECTIONS.installmentPlans]: installments,
    [COLLECTIONS.payments]: payments,
    [COLLECTIONS.categories]: categories,
    [COLLECTIONS.settings]: [{ id: "profile", ...data.settings }]
  };
}

export function fromFirestoreCollections(collections = {}, localData = {}) {
  const local = normalizeData(localData);
  const payments = Array.isArray(collections[COLLECTIONS.payments]) ? collections[COLLECTIONS.payments] : [];
  const localImageByPaymentId = new Map(
    [...local.cardPayments, ...local.transferPayments]
      .filter(item => item.slipImageDataUrl)
      .map(item => [item.id, item.slipImageDataUrl])
  );
  const restoreImage = item => ({
    ...item,
    ...(localImageByPaymentId.has(item.id) ? { slipImageDataUrl: localImageByPaymentId.get(item.id) } : {})
  });
  const profile = (collections[COLLECTIONS.settings] || []).find(item => item.id === "profile") || {};
  const { id: _profileId, ...settings } = profile;
  return normalizeData({
    entries: collections[COLLECTIONS.expenses] || [],
    templates: [
      ...(collections[COLLECTIONS.recurringTemplates] || []).map(item => ({ ...item, type: "recurring" })),
      ...(collections[COLLECTIONS.installmentPlans] || []).map(item => ({ ...item, type: "installment" }))
    ],
    cardPayments: payments.filter(item => item.paymentType === "credit-card").map(restoreImage),
    transferPayments: payments.filter(item => item.paymentType === "transfer-slip").map(restoreImage),
    categories: (collections[COLLECTIONS.categories] || []).map(item => item.name).filter(Boolean),
    settings
  });
}
