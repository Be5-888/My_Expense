import { SCHEMA_VERSION, migrateLegacyData, normalizeData } from "./schema.js";

const BACKUP_FORMAT = "my-expenses-backup";
const TEMPORARY_IMAGE_KEY = /(?:slip|receipt|image|photo).*(?:image|photo|dataurl|blob)|^(?:image|photo|dataurl|blob)/i;

function stripTemporaryImages(value) {
  if (Array.isArray(value)) return value.map(stripTemporaryImages);
  if (!value || typeof value !== "object") {
    if (typeof value === "string" && /^(?:data:image\/|blob:)/i.test(value)) return undefined;
    return value;
  }
  const clean = {};
  for (const [key, child] of Object.entries(value)) {
    if (TEMPORARY_IMAGE_KEY.test(key)) continue;
    const safeChild = stripTemporaryImages(child);
    if (safeChild !== undefined) clean[key] = safeChild;
  }
  return clean;
}

export function removeTemporarySlipData(input) {
  return stripTemporaryImages(normalizeData(input));
}

export function createBackup(data, exportedAt = new Date().toISOString()) {
  return { format: BACKUP_FORMAT, schemaVersion: SCHEMA_VERSION, exportedAt, data: removeTemporarySlipData(data) };
}

export function serializeBackup(data) {
  return JSON.stringify(createBackup(data), null, 2);
}

export function parseBackup(text) {
  let parsed;
  try { parsed = JSON.parse(text); }
  catch { throw new Error("ไฟล์สำรองไม่ใช่ JSON ที่ถูกต้อง"); }
  if (parsed && Array.isArray(parsed.entries) && Array.isArray(parsed.templates)) {
    return removeTemporarySlipData(migrateLegacyData(parsed));
  }
  if (parsed?.format !== BACKUP_FORMAT || !parsed.data || typeof parsed.data !== "object") {
    throw new Error("รูปแบบไฟล์สำรองไม่รองรับ");
  }
  if (!Number.isInteger(parsed.schemaVersion) || parsed.schemaVersion > SCHEMA_VERSION) {
    throw new Error("ไฟล์สำรองมาจากแอปเวอร์ชันใหม่กว่า");
  }
  return removeTemporarySlipData(migrateLegacyData(parsed.data));
}

export function downloadBackup(data, filename = "my-expenses-backup.json") {
  const blob = new Blob([serializeBackup(data)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
