const cents = value => Math.round(Number(value) * 100);
const uniqueIds = values => [...new Set(Array.isArray(values) ? values.filter(Boolean) : [])];

function requirePositiveAmount(value, label) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) throw new Error(`${label} ต้องมากกว่า 0`);
  return amount;
}

export function getCardPaymentCandidates(data, issuer, statementMonth) {
  if (!issuer || !/^\d{4}-\d{2}$/.test(statementMonth || "")) return [];
  return (data.entries || []).filter(entry =>
    !entry.deletedAt &&
    !entry.paid &&
    !entry.paymentId &&
    entry.bank === issuer &&
    entry.paymentMethod === "credit-card" &&
    String(entry.dueDate || "").startsWith(statementMonth)
  );
}

export function createCardPayment(data, input, createId = () => crypto.randomUUID()) {
  const issuer = String(input?.issuer || "").trim();
  const statementMonth = String(input?.statementMonth || "");
  const paidAt = String(input?.paidAt || "");
  const paymentAmount = requirePositiveAmount(input?.paymentAmount, "ยอดชำระ");
  const expenseIds = uniqueIds(input?.expenseIds);
  if (!issuer || !/^\d{4}-\d{2}$/.test(statementMonth) || !paidAt || !expenseIds.length) {
    throw new Error("กรุณาระบุบัตร รอบบิล วันที่ชำระ และเลือกรายการที่ชำระ");
  }
  const candidates = getCardPaymentCandidates(data, issuer, statementMonth);
  const candidateIds = new Set(candidates.map(entry => entry.id));
  if (expenseIds.some(id => !candidateIds.has(id))) {
    throw new Error("มีรายการที่ไม่อยู่ในบัตรหรือรอบบิลที่เลือก หรือถูกชำระไปแล้ว");
  }
  const selected = candidates.filter(entry => expenseIds.includes(entry.id));
  const selectedTotal = selected.reduce((sum, entry) => sum + Number(entry.amount), 0);
  const difference = Math.round((paymentAmount - selectedTotal) * 100) / 100;
  if (Math.abs(difference) > 0.01 && input.confirmAmountDifference !== true) {
    throw new Error("ยอดชำระไม่เท่ากับยอดรายการที่เลือก ต้องยืนยันส่วนต่างก่อน");
  }
  const payment = {
    id: createId(), paymentType: "credit-card", status: "completed",
    issuer, statementMonth, paidAt, paymentAmount, selectedTotal, difference,
    reference: String(input.reference || "").trim(), expenseIds, createdAt: Date.now()
  };
  const entries = (data.entries || []).map(entry => expenseIds.includes(entry.id)
    ? { ...entry, paid: true, paymentId: payment.id }
    : entry);
  return { ...data, entries, cardPayments: [...(data.cardPayments || []), payment] };
}

export function reverseCardPayment(data, paymentId, reversedAt = new Date().toISOString()) {
  const payment = (data.cardPayments || []).find(item => item.id === paymentId && item.status !== "reversed");
  if (!payment) throw new Error("ไม่พบประวัติการชำระที่ยังใช้งานอยู่");
  const entries = (data.entries || []).map(entry => {
    if (entry.paymentId !== paymentId) return entry;
    const { paymentId: _paymentId, ...rest } = entry;
    return { ...rest, paid: false };
  });
  const cardPayments = data.cardPayments.map(item => item.id === paymentId
    ? { ...item, status: "reversed", reversedAt }
    : item);
  return { ...data, entries, cardPayments };
}

export function getTransferSlipCandidates(data, amount) {
  const target = cents(amount);
  if (!Number.isFinite(target) || target <= 0) return [];
  return (data.entries || []).filter(entry =>
    !entry.deletedAt &&
    !entry.paid &&
    !entry.paymentId &&
    !entry.transferSlipId &&
    cents(entry.amount) === target
  );
}

export function createTransferSlipPayment(data, input, createId = () => crypto.randomUUID()) {
  const amount = requirePositiveAmount(input?.amount, "ยอดจากสลิป");
  const paidAt = String(input?.paidAt || "");
  const expenseId = String(input?.expenseId || "");
  if (!paidAt || !expenseId) throw new Error("กรุณาเลือกวันที่โอนและรายการรายจ่ายด้วยตนเอง");
  const candidate = getTransferSlipCandidates(data, amount).find(entry => entry.id === expenseId);
  if (!candidate) throw new Error("รายการที่เลือกไม่ตรงกับยอดสลิปหรือถูกชำระไปแล้ว");
  const payment = {
    id: createId(), paymentType: "transfer-slip", status: "completed",
    paidAt, amount, expenseIds: [expenseId], createdAt: Date.now()
  };
  const entries = data.entries.map(entry => entry.id === expenseId
    ? { ...entry, paid: true, transferSlipId: payment.id }
    : entry);
  return { ...data, entries, transferPayments: [...(data.transferPayments || []), payment] };
}

export function reverseTransferSlipPayment(data, paymentId, reversedAt = new Date().toISOString()) {
  const payment = (data.transferPayments || []).find(item => item.id === paymentId && item.status !== "reversed");
  if (!payment) throw new Error("ไม่พบประวัติการจับคู่สลิปที่ยังใช้งานอยู่");
  const entries = (data.entries || []).map(entry => {
    if (entry.transferSlipId !== paymentId) return entry;
    const { transferSlipId: _transferSlipId, ...rest } = entry;
    return { ...rest, paid: false };
  });
  const transferPayments = data.transferPayments.map(item => item.id === paymentId
    ? { ...item, status: "reversed", reversedAt }
    : item);
  return { ...data, entries, transferPayments };
}
