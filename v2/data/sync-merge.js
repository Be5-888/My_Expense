import { toFirestoreCollections } from "./firestore-mapping.js";

const COLLECTION_KEYS = Object.freeze({
  expenses: "entries",
  recurringTemplates: "templates",
  installmentPlans: "templates",
  payments: null,
  categories: "categories",
  settings: "settings"
});

function revision(record) {
  return Number(record?.updatedAt || record?.createdAt || record?.paidAtTimestamp || 0);
}

function mergeRecords(local = [], remote = []) {
  const result = new Map(remote.filter(item => item?.id).map(item => [item.id, item]));
  let needsUpload = false;
  for (const item of local) {
    if (!item?.id) continue;
    const cloud = result.get(item.id);
    if (!cloud || revision(item) > revision(cloud)) {
      result.set(item.id, item);
      needsUpload = true;
    }
  }
  return { records: [...result.values()], needsUpload };
}

/** Merge remote snapshots with local data using updatedAt; newer local-only records survive reconnect. */
export function mergeCloudAndLocal(local, cloud) {
  const entries = mergeRecords(local.entries, cloud.entries);
  const templates = mergeRecords(local.templates, cloud.templates);
  const cardPayments = mergeRecords(local.cardPayments, cloud.cardPayments);
  const transferPayments = mergeRecords(local.transferPayments, cloud.transferPayments);
  const categories = [...new Set([...(cloud.categories || []), ...(local.categories || [])])];
  const settings = { ...(local.settings || {}), ...(cloud.settings || {}) };
  const data = {
    ...cloud,
    entries: entries.records,
    templates: templates.records,
    cardPayments: cardPayments.records,
    transferPayments: transferPayments.records,
    categories,
    settings
  };
  return {
    data,
    needsUpload: entries.needsUpload || templates.needsUpload || cardPayments.needsUpload ||
      transferPayments.needsUpload || categories.length !== (cloud.categories || []).length
  };
}

/** Return only changed/new Firestore records; never delete a record due to a stale local snapshot. */
export function diffFirestoreCollections(previous, next) {
  const before = toFirestoreCollections(previous);
  const after = toFirestoreCollections(next);
  const changed = {};
  for (const [name, records] of Object.entries(after)) {
    const oldById = new Map((before[name] || []).map(item => [item.id, item]));
    changed[name] = records.filter(item => {
      const old = oldById.get(item.id);
      return !old || JSON.stringify(old) !== JSON.stringify(item);
    });
  }
  return changed;
}
