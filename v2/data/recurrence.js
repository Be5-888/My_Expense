function parseLocalDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day, 12);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : null;
}

function formatDate(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function monthKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function addMonthsClamped(date, offset, day) {
  const year = date.getFullYear();
  const month = date.getMonth() + offset;
  const lastDay = new Date(year, month + 1, 0).getDate();
  return new Date(year, month, Math.min(Math.max(1, day), lastDay), 12);
}

export function generateCurrentMonthEntries(templates, existingEntries, referenceDate = new Date(), createId = () => crypto.randomUUID()) {
  const monthStart = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), 1, 12);
  const monthEnd = new Date(referenceDate.getFullYear(), referenceDate.getMonth() + 1, 0, 12);
  const today = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate(), 12);
  const generated = [];
  const knownKeys = new Set((Array.isArray(existingEntries) ? existingEntries : [])
    .map(item => item.recurringKey || item.installmentKey)
    .filter(Boolean));

  for (const template of Array.isArray(templates) ? templates : []) {
    if (template?.active === false || template?.deletedAt) continue;
    if (!template?.id || !template.startDate || !Number.isFinite(Number(template.amount)) || Number(template.amount) <= 0) continue;
    const start = parseLocalDate(template.startDate);
    if (!start) continue;
    const offset = (referenceDate.getFullYear() - start.getFullYear()) * 12 + referenceDate.getMonth() - start.getMonth();
    if (offset < 0) continue;

    const day = Number(template.day) || start.getDate();
    const due = addMonthsClamped(start, offset, day);
    if (due < monthStart || due > monthEnd) continue;

    if (template.type === "installment") {
      const total = Math.floor(Number(template.totalMonths));
      const installmentNumber = offset + 1;
      if (!Number.isInteger(total) || total < 1 || installmentNumber > total) continue;
      if (Array.isArray(template.skippedNumbers) && template.skippedNumbers.includes(installmentNumber)) continue;
      const installmentKey = `${template.id}:${installmentNumber}`;
      if (knownKeys.has(installmentKey)) continue;
      generated.push({
        id: createId(), title: template.title, amount: Number(template.amount), dueDate: formatDate(due),
        category: template.category || "ทั่วไป", bank: template.bank || "", paid: false,
        installmentKey, installmentPlanId: template.id, installmentNumber, installmentTotal: total
      });
      knownKeys.add(installmentKey);
      continue;
    }

    const duration = Math.floor(Number(template.durationMonths)) || 0;
    if (duration > 0 && offset >= duration) continue;
    if (due < today) continue;
    const recurringKey = `${template.id}:${monthKey(referenceDate)}`;
    if (knownKeys.has(recurringKey)) continue;
    generated.push({
      id: createId(), title: template.title, amount: Number(template.amount), dueDate: formatDate(due),
      category: template.category || "ทั่วไป", bank: template.bank || "", paid: false,
      recurringKey, templateId: template.id
    });
    knownKeys.add(recurringKey);
  }
  return generated;
}
