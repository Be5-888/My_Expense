/**
 * Owns a slip file only for the duration of OCR/verification.
 * Never serializes, caches, or uploads the file.
 */
export function createTemporarySlipSession(file, {
  createUrl = value => URL.createObjectURL(value),
  revokeUrl = url => URL.revokeObjectURL(url),
  onRelease = () => {}
} = {}) {
  if (!file) throw new Error("กรุณาเลือกรูปสลิปก่อน");
  let currentFile = file;
  let previewUrl = createUrl(file);
  let disposed = false;

  return {
    get file() {
      if (disposed) throw new Error("รูปสลิปถูกเคลียร์แล้ว");
      return currentFile;
    },
    get previewUrl() {
      return disposed ? null : previewUrl;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      currentFile = null;
      if (previewUrl) revokeUrl(previewUrl);
      previewUrl = null;
      onRelease();
    }
  };
}

export async function processTemporarySlip(file, readSlip, options = {}) {
  if (typeof readSlip !== "function") throw new TypeError("readSlip must be a function");
  const session = createTemporarySlipSession(file, options);
  try {
    return await readSlip(session.file, session.previewUrl);
  } finally {
    session.dispose();
  }
}
