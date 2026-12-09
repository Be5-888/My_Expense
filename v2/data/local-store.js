import { createEmptyData, migrateLegacyData } from "./schema.js";
import { removeTemporarySlipData } from "./backup.js";

const KEY_PREFIX = "myExpenses.v2.user.";
const LEGACY_USER_KEY_PREFIX = "myExpenses.preview.v1.user.";

function storageKey(uid) {
  if (typeof uid !== "string" || !uid.trim()) throw new Error("Firebase UID is required.");
  return KEY_PREFIX + uid;
}

export function loadLocalData(uid) {
  const key = storageKey(uid);
  try {
    const raw = localStorage.getItem(key);
    const legacyRaw = raw ? null : localStorage.getItem(LEGACY_USER_KEY_PREFIX + uid);
    if (!raw && !legacyRaw) return createEmptyData();
    const clean = removeTemporarySlipData(migrateLegacyData(JSON.parse(raw || legacyRaw)));
    const serialized = JSON.stringify(clean);
    if (serialized !== raw) localStorage.setItem(key, serialized);
    return clean;
  } catch (error) {
    console.error("Could not read local expense data:", error);
    return createEmptyData();
  }
}

export function saveLocalData(uid, data) {
  const normalized = removeTemporarySlipData(data);
  localStorage.setItem(storageKey(uid), JSON.stringify(normalized));
  return normalized;
}

export function clearLocalData(uid) {
  localStorage.removeItem(storageKey(uid));
}
