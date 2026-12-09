import { createEmptyData, normalizeData } from "./schema.js";
const KEY_PREFIX="myExpenses.v2.user.";
function storageKey(uid){if(typeof uid!=="string"||!uid.trim())throw new Error("Firebase UID is required.");return KEY_PREFIX+uid}
export function loadLocalData(uid){try{const raw=localStorage.getItem(storageKey(uid));return raw?normalizeData(JSON.parse(raw)):createEmptyData()}catch(error){console.error("Could not read local expense data:",error);return createEmptyData()}}
export function saveLocalData(uid,data){const normalized=normalizeData(data);localStorage.setItem(storageKey(uid),JSON.stringify(normalized));return normalized}
export function clearLocalData(uid){localStorage.removeItem(storageKey(uid))}
