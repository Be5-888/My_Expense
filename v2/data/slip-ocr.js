import { processTemporarySlip } from "./temporary-slip.js";

const TESSERACT_SCRIPTS = [
  "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js",
  "https://unpkg.com/tesseract.js@5/dist/tesseract.min.js"
];

let enginePromise;

function loadTesseract() {
  if (globalThis.Tesseract) return Promise.resolve(globalThis.Tesseract);
  if (enginePromise) return enginePromise;
  enginePromise = new Promise((resolve, reject) => {
    let index = 0;
    const tryNext = () => {
      if (index >= TESSERACT_SCRIPTS.length) {
        reject(new Error("โหลดระบบ OCR จาก CDN ไม่สำเร็จ"));
        return;
      }
      const script = document.createElement("script");
      script.src = TESSERACT_SCRIPTS[index++];
      script.async = true;
      script.onload = () => globalThis.Tesseract
        ? resolve(globalThis.Tesseract)
        : (script.remove(), tryNext());
      script.onerror = () => {
        script.remove();
        tryNext();
      };
      document.head.append(script);
    };
    tryNext();
  }).catch(error => {
    enginePromise = null;
    throw error;
  });
  return enginePromise;
}

function toAmount(value) {
  const amount = Number(String(value).replaceAll(",", ""));
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}

export function extractSlipAmounts(text) {
  const source = String(text || "");
  const patterns = [
    /(?:ยอดเงิน|จำนวนเงิน|ยอดโอน|amount|total|transfer(?:red)?)[^\d]{0,24}(\d[\d,]*(?:\.\d{1,2})?)/gi,
    /(?:฿|THB)\s*(\d[\d,]*(?:\.\d{1,2})?)/gi,
    /(\d[\d,]*(?:\.\d{1,2})?)\s*(?:฿|THB|บาท)/gi
  ];
  const amounts = new Set();
  for (const pattern of patterns) {
    for (const match of source.matchAll(pattern)) {
      const amount = toAmount(match[1]);
      if (amount !== null) amounts.add(amount);
    }
  }
  return [...amounts].sort((a, b) => a - b);
}

/**
 * OCR runs in the browser. The image File is passed to Tesseract locally;
 * only OCR text/amount candidates are returned. The caller must still ask
 * the user to confirm an amount and any matching expense.
 */
export async function recognizeSlip(file, { onProgress = () => {} } = {}) {
  if (!file) throw new Error("กรุณาเลือกรูปสลิปก่อน");
  const Tesseract = await loadTesseract();
  const worker = await Tesseract.createWorker("tha+eng", 1, {
    logger: message => onProgress(message)
  });
  try {
    const result = await worker.recognize(file);
    const text = result?.data?.text || "";
    return { text, amountCandidates: extractSlipAmounts(text) };
  } finally {
    await worker.terminate();
  }
}


/** OCR a selected slip and always release its File, preview URL, and picker value. */
export function processSlipImage(file, {
  onProgress = () => {},
  inputElement = null,
  previewElement = null,
  onRelease = () => {}
} = {}) {
  return processTemporarySlip(
    file,
    temporaryFile => recognizeSlip(temporaryFile, { onProgress }),
    { inputElement, previewElement, onRelease }
  );
}
