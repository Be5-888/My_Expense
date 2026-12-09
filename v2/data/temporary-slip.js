/**
 * Keeps a selected slip in memory only while it is being inspected.
 * Call dispose after OCR/confirmation or cancellation; no persistence is performed.
 */
export function createTemporarySlipSession(file, {
  createUrl = value => URL.createObjectURL(value),
  revokeUrl = url => URL.revokeObjectURL(url),
  inputElement = null,
  previewElement = null,
  onRelease = () => {}
} = {}) {
  if (!file) throw new Error("กรุณาเลือกรูปสลิปก่อน");
  let currentFile = file;
  let previewUrl = createUrl(file);
  let disposed = false;

  if (previewElement && previewUrl) previewElement.src = previewUrl;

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
      const urlToRevoke = previewUrl;
      previewUrl = null;
      try {
        if (previewElement) previewElement.removeAttribute("src");
        if (inputElement) inputElement.value = "";
        if (urlToRevoke) revokeUrl(urlToRevoke);
      } finally {
        onRelease();
      }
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
