import { SCHEMA_VERSION, migrateLegacyData, normalizeData } from "./schema.js";

const BACKUP_FORMAT = "my-expenses-backup";
const TEMPORARY_IMAGE_FIELDS = ["slipImageDataUrl", "slipImage", "slipImageBlob", "imageDataUrl", "receiptImageDataUrl"];

function stripTemporaryImages(record) {
  if (!record || typeof record !== "object" || Array.isArray(record)) return record;
  const clean = { ...record };
  for (const field of TEMPORARY_IMAGE_FIELDS) delete clean[field];
  return clean;
}

export function removeTemporarySlipData(input) {
  const data = normalizeData(input);
  return {
    ...data,
    entries: data.entries.map(stripTemporaryImages),
    templates: data.templates.map(stripTemporaryImages),
    cardPayments: data.cardPayments.map(stripTemporaryImages),
    transferPayments: data.transferPayments.map(stripTemporaryImages)
  };
}

export function createBackup(data, exportedAt = new Date().toISOString()) {
  return {
    format: BACKUP_FORMAT,
    schemaVersion: SCHEMA_VERSION,
    exportedAt,
    data: removeTemporarySlipData(data)
  };
}

export function serializeBackup(data) {
  return JSON.stringify(createBackup(data), null, 2);
}

export function parseBackup(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("ไฟล์สำรองไม่ใช่ JSON ที่ถูกต้อง");
  }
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
  queueMicrotask(() => URL.revokeObjectURL(url));
}
