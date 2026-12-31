import { COLLECTIONS } from "./schema.js";
import { removeTemporarySlipData } from "./backup.js";

export function toFirestoreCollections(input) {
  const data = removeTemporarySlipData(input);
  const recurring = data.templates.filter(item => item.type !== "installment");
  const installments = data.templates.filter(item => item.type === "installment");
  const payments = [
    ...data.cardPayments.map(item => ({ ...item, paymentType: "credit-card" })),
    ...data.transferPayments.map(item => ({ ...item, paymentType: "transfer-slip" }))
  ];
  const categories = data.categories.map(name => ({
    id: encodeURIComponent(name.toLocaleLowerCase("th-TH")),
    name
  }));
  return {
    [COLLECTIONS.expenses]: data.entries,
    [COLLECTIONS.incomes]: data.incomes,
    [COLLECTIONS.recurringTemplates]: recurring,
    [COLLECTIONS.installmentPlans]: installments,
    [COLLECTIONS.payments]: payments,
    [COLLECTIONS.categories]: categories,
    [COLLECTIONS.settings]: [{ id: "profile", ...data.settings }]
  };
}

export function fromFirestoreCollections(collections = {}) {
  const payments = Array.isArray(collections[COLLECTIONS.payments]) ? collections[COLLECTIONS.payments] : [];
  const profile = (collections[COLLECTIONS.settings] || []).find(item => item.id === "profile") || {};
  const { id: _profileId, ...settings } = profile;
  return removeTemporarySlipData({
    entries: collections[COLLECTIONS.expenses] || [],
    incomes: collections[COLLECTIONS.incomes] || [],
    templates: [
      ...(collections[COLLECTIONS.recurringTemplates] || []).map(item => ({ ...item, type: "recurring" })),
      ...(collections[COLLECTIONS.installmentPlans] || []).map(item => ({ ...item, type: "installment" }))
    ],
    cardPayments: payments.filter(item => item.paymentType === "credit-card"),
    transferPayments: payments.filter(item => item.paymentType === "transfer-slip"),
    categories: (collections[COLLECTIONS.categories] || []).map(item => item.name).filter(Boolean),
    settings
  });
}
