export const SCHEMA_VERSION = 1;

export const COLLECTIONS = Object.freeze({
  expenses: "expenses",
  incomes: "incomes",
  recurringTemplates: "recurringTemplates",
  installmentPlans: "installmentPlans",
  payments: "payments",
  categories: "categories",
  settings: "settings"
});

const asArray = value => Array.isArray(value) ? value : [];

export function createEmptyData() {
  return {
    schemaVersion: SCHEMA_VERSION,
    entries: [],
    incomes: [],
    templates: [],
    cardPayments: [],
    transferPayments: [],
    categories: [],
    settings: {}
  };
}

export function normalizeData(value = {}) {
  const templates = asArray(value.templates);
  return {
    schemaVersion: SCHEMA_VERSION,
    entries: asArray(value.entries),
    incomes: asArray(value.incomes),
    templates,
    cardPayments: asArray(value.cardPayments),
    transferPayments: asArray(value.transferPayments),
    categories: [...new Set(asArray(value.categories).map(item => String(item).trim()).filter(Boolean))],
    settings: value.settings && typeof value.settings === "object" && !Array.isArray(value.settings)
      ? value.settings
      : {}
  };
}

export function migrateLegacyData(value = {}) {
  const source = normalizeData(value);
  const recurring = [];
  const installments = [];

  for (const template of source.templates) {
    if (!template || typeof template !== "object" || !template.id) continue;
    if (template.type === "installment" || Number(template.totalMonths) > 0) {
      installments.push({ ...template, type: "installment" });
    } else {
      recurring.push({ ...template, type: "recurring" });
    }
  }

  const categories = new Set(source.categories);
  for (const item of [...source.entries, ...source.templates]) {
    if (item?.category) categories.add(String(item.category).trim());
  }

  return {
    schemaVersion: SCHEMA_VERSION,
    entries: source.entries.map(item => ({
      ...item,
      paymentMethod: item.paymentMethod || (item.bank ? "credit-card" : "other")
    })),
    incomes: source.incomes,
    templates: [...recurring, ...installments],
    cardPayments: source.cardPayments,
    transferPayments: source.transferPayments,
    categories: [...categories].filter(Boolean),
    settings: source.settings
  };
}

export function assertUserId(uid) {
  if (typeof uid !== "string" || !uid.trim()) {
    throw new Error("A signed-in Firebase UID is required.");
  }
  return uid;
}

export function assertRecord(record) {
  if (!record || typeof record !== "object" || Array.isArray(record)) {
    throw new Error("Record must be an object.");
  }
  if (typeof record.id !== "string" || !record.id.trim()) {
    throw new Error("Every synced record must have a stable string id.");
  }
  return record;
}
