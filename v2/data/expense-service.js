function requireText(value, label) {
  const text = String(value || "").trim();
  if (!text) throw new Error(`${label} ต้องไม่เว้นว่าง`);
  return text;
}

function requireDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ""))) throw new Error("กรุณาระบุวันที่ให้ถูกต้อง");
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    throw new Error("วันที่ไม่ถูกต้อง");
  }
  return value;
}

function requireAmount(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) throw new Error("จำนวนเงินต้องมากกว่า 0");
  return amount;
}

function requireId(createId) {
  const id = createId();
  if (!id) throw new Error("ไม่สามารถสร้างรหัสรายการได้");
  return id;
}

export function addExpense(data, input, createId = () => crypto.randomUUID()) {
  const bank = String(input?.bank || "").trim();
  if (input?.kind === "credit" && !bank) throw new Error("กรุณาเลือกธนาคาร/ผู้ออกบัตร");
  const entry = {
    id: requireId(createId),
    title: requireText(input?.title, "ชื่อรายการ"),
    amount: requireAmount(input?.amount),
    dueDate: requireDate(input?.dueDate),
    category: String(input?.category || "ทั่วไป").trim() || "ทั่วไป",
    bank,
    paymentMethod: input?.kind === "credit" ? "credit-card" : "other",
    paid: false,
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
  return { ...data, entries: [...(data.entries || []), entry] };
}


export function addIncome(data, input, createId = () => crypto.randomUUID()) {
  const income = {
    id: requireId(createId),
    title: String(input?.title || "รายรับ").trim() || "รายรับ",
    amount: requireAmount(input?.amount),
    dueDate: requireDate(input?.dueDate),
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
  return { ...data, incomes: [...(data.incomes || []), income] };
}

export function addRecurringTemplate(data, input, createId = () => crypto.randomUUID()) {
  const rawDuration = input?.durationMonths;
  const durationMonths = rawDuration === "" || rawDuration === null || rawDuration === undefined ? 0 : Number(rawDuration);
  if (!Number.isInteger(durationMonths) || durationMonths < 0 || durationMonths > 360) {
    throw new Error("ระยะเวลารายการประจำต้องอยู่ระหว่าง 1–360 เดือน หรือไม่จำกัด");
  }
  const startDate = requireDate(input?.startDate);
  const template = {
    id: requireId(createId),
    type: "recurring",
    title: requireText(input?.title, "ชื่อรายการ"),
    amount: requireAmount(input?.amount),
    startDate,
    day: Number(startDate.slice(-2)),
    durationMonths,
    category: String(input?.category || "ทั่วไป").trim() || "ทั่วไป",
    bank: String(input?.bank || "").trim(),
    active: true,
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
  return { ...data, templates: [...(data.templates || []), template] };
}

export function addInstallmentPlan(data, input, createId = () => crypto.randomUUID()) {
  const totalMonths = Number(input?.totalMonths);
  if (!Number.isInteger(totalMonths) || totalMonths < 1 || totalMonths > 120) throw new Error("จำนวนงวดต้องเป็นจำนวนเต็มระหว่าง 1–120 เดือน");
  const startDate = requireDate(input?.startDate);
  const template = {
    id: requireId(createId),
    type: "installment",
    title: requireText(input?.title, "ชื่อรายการ"),
    amount: requireAmount(input?.amount),
    startDate,
    day: Number(startDate.slice(-2)),
    totalMonths,
    skippedNumbers: [],
    category: String(input?.category || "ทั่วไป").trim() || "ทั่วไป",
    bank: String(input?.bank || "").trim(),
    active: true,
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
  return { ...data, templates: [...(data.templates || []), template] };
}

export function stopRecurringTemplate(data, templateId) {
  const templates = (data.templates || []).map(template => template.id === templateId && template.type !== "installment"
    ? { ...template, active: false, stoppedAt: Date.now(), updatedAt: Date.now() }
    : template);
  return { ...data, templates };
}

export function skipInstallment(data, templateId, installmentNumber) {
  const number = Number(installmentNumber);
  const template = (data.templates || []).find(item => item.id === templateId && item.type === "installment");
  if (!template) throw new Error("ไม่พบแผนผ่อน");
  if (!Number.isInteger(number) || number < 1 || number > Number(template.totalMonths)) {
    throw new Error("ลำดับงวดไม่ถูกต้อง");
  }
  const installmentKey = `${templateId}:${number}`;
  const current = (data.entries || []).find(entry => entry.installmentKey === installmentKey && !entry.deletedAt);
  if (current?.paid) throw new Error("งวดนี้ชำระแล้ว ไม่สามารถข้ามได้");
  const now = Date.now();
  const templates = data.templates.map(item => item.id === templateId
    ? { ...item, skippedNumbers: [...new Set([...(item.skippedNumbers || []), number])], updatedAt: now }
    : item);
  const entries = (data.entries || []).map(entry => entry.installmentKey === installmentKey
    ? { ...entry, deletedAt: now, updatedAt: now }
    : entry);
  return { ...data, templates, entries };
}

export function addCustomCategory(data, name) {
  const category = requireText(name, "ชื่อหมวดหมู่");
  const categories = [...(data.categories || [])];
  if (!categories.some(value => String(value).trim().toLocaleLowerCase("th-TH") === category.toLocaleLowerCase("th-TH"))) {
    categories.push(category);
  }
  return { ...data, categories };
}
