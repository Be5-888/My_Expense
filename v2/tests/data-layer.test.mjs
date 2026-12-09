import test from "node:test";
import assert from "node:assert/strict";
import { createEmptyData, migrateLegacyData, normalizeData } from "../data/schema.js";
import { createBackup, parseBackup, serializeBackup } from "../data/backup.js";
import { fromFirestoreCollections, toFirestoreCollections } from "../data/firestore-mapping.js";
import { loadLocalData, saveLocalData } from "../data/local-store.js";

test("empty data has a stable schema version and all required collections", () => {
  const data = createEmptyData();
  assert.equal(data.schemaVersion, 1);
  assert.deepEqual(data.entries, []);
  assert.deepEqual(data.templates, []);
  assert.deepEqual(data.cardPayments, []);
});

test("legacy recurring and installment templates remain distinguishable", () => {
  const migrated = migrateLegacyData({
    entries: [{ id: "e1", title: "Rent", amount: 9000 }],
    templates: [
      { id: "r1", title: "Phone", startDate: "2026-12-01" },
      { id: "i1", title: "Laptop", type: "installment", totalMonths: 10 }
    ]
  });
  assert.equal(migrated.templates.find(x => x.id === "r1").type, "recurring");
  assert.equal(migrated.templates.find(x => x.id === "i1").type, "installment");
  assert.equal(migrated.entries.length, 1);
});

test("backup preserves expense records but never persists temporary slip images", () => {
  const source = normalizeData({
    entries: [{ id: "e1", amount: 120 }],
    cardPayments: [{ id: "p1", slipImageDataUrl: "data:image/jpeg;base64,abc" }],
    transferPayments: [{ id: "p2", receiptImageDataUrl: "data:image/jpeg;base64,def" }]
  });
  const serialized = serializeBackup(source);
  const restored = parseBackup(serialized);
  assert.equal(restored.entries[0].amount, 120);
  assert.equal("slipImageDataUrl" in restored.cardPayments[0], false);
  assert.equal("receiptImageDataUrl" in restored.transferPayments[0], false);
  assert.equal(serialized.includes("base64"), false);
});

test("old raw JSON backup remains importable and migrates legacy installment templates", () => {
  const restored = parseBackup(JSON.stringify({
    entries: [{ id: "e-old", amount: 250 }],
    templates: [
      { id: "r-old", title: "Internet", durationMonths: 12 },
      { id: "i-old", title: "Phone", totalMonths: 6 }
    ],
    cardPayments: [{ id: "p-old", slipImageDataUrl: "data:image/jpeg;base64,abc" }]
  }));
  assert.equal(restored.entries[0].id, "e-old");
  assert.equal(restored.templates.find(x => x.id === "r-old").type, "recurring");
  assert.equal(restored.templates.find(x => x.id === "i-old").type, "installment");
  assert.equal("slipImageDataUrl" in restored.cardPayments[0], false);
});

test("Firestore mapping separates installment plans and never sends slip images", () => {
  const mapped = toFirestoreCollections({
    entries: [{ id: "e1", amount: 100 }],
    templates: [
      { id: "r1", title: "Internet" },
      { id: "i1", type: "installment", totalMonths: 3 }
    ],
    cardPayments: [{ id: "p1", slipImageDataUrl: "data:image/jpeg;base64,abc", attachment: { preview: "blob:temporary" } }],
    transferPayments: [{ id: "p2", slipImageDataUrl: "data:image/jpeg;base64,def" }],
    categories: ["บ้าน"]
  });
  assert.equal(mapped.expenses.length, 1);
  assert.equal(mapped.recurringTemplates.length, 1);
  assert.equal(mapped.installmentPlans.length, 1);
  assert.equal(mapped.payments.length, 2);
  assert.equal("slipImageDataUrl" in mapped.payments[0], false);
  assert.equal("slipImageDataUrl" in mapped.payments[1], false);
});

test("Firestore restore never rehydrates temporary slip images from local state", () => {
  const restored = fromFirestoreCollections({
    expenses: [],
    recurringTemplates: [],
    installmentPlans: [],
    payments: [{ id: "p1", paymentType: "credit-card", slipImageDataUrl: "data:image/jpeg;base64,abc" }],
    categories: [],
    settings: []
  });
  assert.equal(restored.cardPayments.length, 1);
  assert.equal("slipImageDataUrl" in restored.cardPayments[0], false);
});

import { createTemporarySlipSession, processTemporarySlip } from "../data/temporary-slip.js";
import { extractSlipAmounts } from "../data/slip-ocr.js";
import { userCollection, putUserRecord, removeUserRecord, watchAllUserCollections, subscribeUserData } from "../data/firestore-store.js";
import { generateCurrentMonthEntries } from "../data/recurrence.js";
import { createCardPayment, reverseCardPayment, getCardPaymentCandidates, getTransferSlipCandidates, createTransferSlipPayment, reverseTransferSlipPayment, unpayExpense } from "../data/payments.js";
import { addExpense, addRecurringTemplate, addInstallmentPlan, stopRecurringTemplate, skipInstallment, addCustomCategory } from "../data/expense-service.js";
import { mergeCloudAndLocal, diffFirestoreCollections } from "../data/sync-merge.js";

test("temporary slip session releases file reference and preview URL once", () => {
  const file = { name: "slip.jpg" };
  const revoked = [];
  let released = 0;
  const session = createTemporarySlipSession(file, {
    createUrl: value => value.name + "-preview",
    revokeUrl: url => revoked.push(url),
    onRelease: () => released++
  });
  assert.equal(session.file, file);
  assert.equal(session.previewUrl, "slip.jpg-preview");
  session.dispose();
  session.dispose();
  assert.deepEqual(revoked, ["slip.jpg-preview"]);
  assert.equal(released, 1);
  assert.equal(session.previewUrl, null);
  assert.throws(() => session.file, /เคลียร์แล้ว/);
});

test("temporary slip processing releases the image after OCR succeeds", async () => {
  const revoked = [];
  let released = 0;
  const result = await processTemporarySlip({ name: "slip.png" }, async file => {
    assert.equal(file.name, "slip.png");
    return { amount: 1234 };
  }, {
    createUrl: () => "blob:temporary",
    revokeUrl: url => revoked.push(url),
    onRelease: () => released++
  });
  assert.deepEqual(result, { amount: 1234 });
  assert.deepEqual(revoked, ["blob:temporary"]);
  assert.equal(released, 1);
});

test("temporary slip processing releases the image when OCR throws", async () => {
  const revoked = [];
  await assert.rejects(
    processTemporarySlip({ name: "slip.png" }, async () => { throw new Error("OCR failed"); }, {
      createUrl: () => "blob:temporary",
      revokeUrl: url => revoked.push(url)
    }),
    /OCR failed/
  );
  assert.deepEqual(revoked, ["blob:temporary"]);
});


test("local storage never writes temporary image payloads and scrubs legacy local copies", () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: key => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value),
    removeItem: key => store.delete(key)
  };
  saveLocalData("uid-a", {
    entries: [{ id: "e1", amount: 50 }],
    cardPayments: [{ id: "p1", slipImageDataUrl: "data:image/png;base64,secret" }]
  });
  const key = "myExpenses.v2.user.uid-a";
  assert.equal(store.get(key).includes("base64"), false);
  store.set(key, JSON.stringify({
    entries: [], templates: [],
    cardPayments: [{ id: "old", slipImageDataUrl: "data:image/png;base64,old" }]
  }));
  const loaded = loadLocalData("uid-a");
  assert.equal("slipImageDataUrl" in loaded.cardPayments[0], false);
  assert.equal(store.get(key).includes("base64"), false);
  delete globalThis.localStorage;
});


test("temporary slip cleanup clears the selected input and preview element", () => {
  const inputElement = { value: "fakepath/slip.jpg" };
  const attributes = new Set(["src"]);
  const previewElement = { removeAttribute: name => attributes.delete(name), set src(value) { this.url = value; } };
  const session = createTemporarySlipSession({ name: "slip.jpg" }, {
    createUrl: () => "blob:preview",
    revokeUrl: () => {},
    inputElement,
    previewElement
  });
  assert.equal(previewElement.url, "blob:preview");
  session.dispose();
  assert.equal(inputElement.value, "");
  assert.equal(attributes.has("src"), false);
});


test("slip OCR amount extraction returns unique currency and labeled values", () => {
  assert.deepEqual(
    extractSlipAmounts("ยอดเงิน 1,250.00 บาท\\nค่าธรรมเนียม 0.00\\nTHB 1,250.00"),
    [1250]
  );
});

test("slip OCR does not infer amounts from unrelated dates or account digits", () => {
  assert.deepEqual(extractSlipAmounts("วันที่ 09/12/2026\\nบัญชี xxx123456"), []);
});

test("slip OCR preserves multiple distinct candidates for user confirmation", () => {
  assert.deepEqual(
    extractSlipAmounts("ยอดโอน 1,200.00 บาท\\nAmount 1,250.00 THB"),
    [1200, 1250]
  );
});


test("Firestore adapter always scopes reads and writes to the supplied UID", async () => {
  const calls = [];
  const sdk = {
    collection: (_db, ...parts) => ({ path: parts.join("/") }),
    doc: (parent, ...parts) => ({ path: parent.path ? [parent.path, ...parts].join("/") : parts.join("/") }),
    setDoc: async (ref, value, options) => calls.push({ type: "set", path: ref.path, value, options }),
    deleteDoc: async ref => calls.push({ type: "delete", path: ref.path })
  };
  assert.equal(userCollection({}, "uid-123", "expenses", sdk).path, "users/uid-123/expenses");
  await putUserRecord({}, "uid-123", "expenses", {
    id: "expense-1", amount: 99, slipImageDataUrl: "data:image/jpeg;base64,secret"
  }, sdk);
  await removeUserRecord({}, "uid-123", "expenses", "expense-1", sdk);
  assert.equal(calls[0].path, "users/uid-123/expenses/expense-1");
  assert.equal("slipImageDataUrl" in calls[0].value, false);
  assert.equal(calls[1].path, "users/uid-123/expenses/expense-1");
  assert.throws(() => userCollection({}, "", "expenses", sdk), /UID/);
  assert.throws(() => userCollection({}, "uid-123", "users", sdk), /Unknown/);
});

test("Firestore collection watchers can be stopped together", () => {
  const subscriptions = [];
  const sdk = {
    collection: (_db, ...parts) => ({ path: parts.join("/") }),
    onSnapshot: (ref, onNext, onError) => {
      subscriptions.push(ref.path);
      return () => subscriptions.push("stopped:" + ref.path);
    }
  };
  const stop = watchAllUserCollections({}, "uid-456", {}, sdk);
  assert.equal(subscriptions.length, 6);
  assert.ok(subscriptions.every(path => path.startsWith("users/uid-456/")));
  stop();
  assert.equal(subscriptions.filter(path => path.startsWith("stopped:")).length, 6);
});


test("recurring templates generate only current and future items, without duplicates", () => {
  const templates = [
    { id: "r1", title: "Rent", amount: 9000, startDate: "2026-12-15", day: 15, durationMonths: 3 },
    { id: "past", title: "Old bill", amount: 100, startDate: "2026-12-01", day: 1, durationMonths: 0 },
    { id: "future", title: "Future plan", amount: 200, startDate: "2027-01-01", day: 1, durationMonths: 0 }
  ];
  const created = generateCurrentMonthEntries(templates, [], new Date(2026, 11, 9, 12), () => "new-id");
  assert.equal(created.length, 1);
  assert.equal(created[0].dueDate, "2026-12-15");
  assert.equal(created[0].recurringKey, "r1:2026-12");
  assert.deepEqual(generateCurrentMonthEntries(templates, created, new Date(2026, 11, 9, 12)), []);
});

test("installment generation tracks current installment and fixed total", () => {
  const template = { id: "i1", type: "installment", title: "Laptop", amount: 3000, startDate: "2026-10-31", totalMonths: 3 };
  const created = generateCurrentMonthEntries([template], [], new Date(2026, 11, 9, 12), () => "installment-id");
  assert.equal(created.length, 1);
  assert.equal(created[0].dueDate, "2026-12-31");
  assert.equal(created[0].installmentNumber, 3);
  assert.equal(created[0].installmentTotal, 3);
});


test("credit-card payment marks only manually selected entries and preserves partial unpaid items", () => {
  const source = { entries: [
    { id: "a", amount: 100, bank: "KBank", paymentMethod: "credit-card", dueDate: "2026-12-10", paid: false },
    { id: "b", amount: 200, bank: "KBank", paymentMethod: "credit-card", dueDate: "2026-12-15", paid: false },
    { id: "c", amount: 300, bank: "SCB", paymentMethod: "credit-card", dueDate: "2026-12-15", paid: false }
  ] };
  assert.equal(getCardPaymentCandidates(source, "KBank", "2026-12").length, 2);
  const result = createCardPayment(source, {
    issuer: "KBank", statementMonth: "2026-12", paidAt: "2026-12-20",
    paymentAmount: 100, expenseIds: ["a"]
  }, () => "payment-1");
  assert.equal(result.entries.find(x => x.id === "a").paid, true);
  assert.equal(result.entries.find(x => x.id === "b").paid, false);
  assert.equal(result.entries.find(x => x.id === "c").paid, false);
});

test("credit-card payment requires explicit confirmation for amount difference", () => {
  const source = { entries: [{ id: "a", amount: 100, bank: "KBank", paymentMethod: "credit-card", dueDate: "2026-12-10", paid: false }] };
  assert.throws(() => createCardPayment(source, {
    issuer: "KBank", statementMonth: "2026-12", paidAt: "2026-12-20",
    paymentAmount: 110, expenseIds: ["a"]
  }), /ยืนยันส่วนต่าง/);
});

test("reversing a card payment changes only linked entries and retains payment history", () => {
  const source = { entries: [
    { id: "a", amount: 100, paid: true, paymentId: "p1" },
    { id: "b", amount: 200, paid: true, paymentId: "p2" }
  ], cardPayments: [{ id: "p1", expenseIds: ["a"], status: "completed" }] };
  const result = reverseCardPayment(source, "p1", "2026-12-09T00:00:00Z");
  assert.equal(result.entries.find(x => x.id === "a").paid, false);
  assert.equal(result.entries.find(x => x.id === "b").paid, true);
  assert.equal(result.cardPayments[0].status, "reversed");
});

test("transfer slip candidates require exact amount and manual item selection", () => {
  const source = { entries: [
    { id: "a", amount: 250, paid: false },
    { id: "b", amount: 250, paid: false },
    { id: "c", amount: 251, paid: false }
  ] };
  assert.equal(getTransferSlipCandidates(source, 250).length, 2);
  const result = createTransferSlipPayment(source, {
    amount: 250, paidAt: "2026-12-09", expenseId: "b"
  }, () => "transfer-1");
  assert.equal(result.entries.find(x => x.id === "a").paid, false);
  assert.equal(result.entries.find(x => x.id === "b").paid, true);
  assert.equal(result.entries.find(x => x.id === "c").paid, false);
});

test("reversing a transfer slip keeps history and unpays only its linked expense", () => {
  const source = {
    entries: [{ id: "a", paid: true, transferSlipId: "t1" }, { id: "b", paid: true }],
    transferPayments: [{ id: "t1", expenseIds: ["a"], status: "completed" }]
  };
  const result = reverseTransferSlipPayment(source, "t1", "2026-12-09T00:00:00Z");
  assert.equal(result.entries.find(x => x.id === "a").paid, false);
  assert.equal(result.entries.find(x => x.id === "b").paid, true);
  assert.equal(result.transferPayments[0].status, "reversed");
});


test("expense creation validates required fields and stores a normal expense", () => {
  const result = addExpense({ entries: [] }, {
    title: "Internet", amount: 590, dueDate: "2026-12-20", category: "บ้าน", bank: ""
  }, () => "expense-1");
  assert.equal(result.entries[0].id, "expense-1");
  assert.equal(result.entries[0].paid, false);
  assert.throws(() => addExpense({ entries: [] }, { title: "", amount: 0 }), /ชื่อรายการ/);
});

test("recurring creation stores one template and does not create a normal expense", () => {
  const result = addRecurringTemplate({ entries: [], templates: [] }, {
    title: "Rent", amount: 9000, startDate: "2026-12-15", durationMonths: 0
  }, () => "recurring-1");
  assert.equal(result.templates.length, 1);
  assert.equal(result.templates[0].type, "recurring");
  assert.equal(result.templates[0].durationMonths, 0);
  assert.equal(result.entries.length, 0);
});

test("installment plans have a fixed number of months and can skip a single installment", () => {
  const created = addInstallmentPlan({ templates: [] }, {
    title: "Phone", amount: 1500, startDate: "2026-12-10", totalMonths: 12
  }, () => "installment-1");
  const skipped = skipInstallment(created, "installment-1", 3);
  assert.equal(skipped.templates[0].totalMonths, 12);
  assert.deepEqual(skipped.templates[0].skippedNumbers, [3]);
  assert.throws(() => addInstallmentPlan({ templates: [] }, {
    title: "Bad", amount: 1, startDate: "2026-12-10", totalMonths: 0
  }), /จำนวนงวด/);
});

test("stopping a recurring template does not remove historical expense entries", () => {
  const source = {
    entries: [{ id: "old", recurringKey: "r1:2026-11" }],
    templates: [{ id: "r1", type: "recurring", active: true }]
  };
  const result = stopRecurringTemplate(source, "r1");
  assert.equal(result.templates[0].active, false);
  assert.equal(result.entries.length, 1);
});

test("custom categories are trimmed and deduplicated", () => {
  const result = addCustomCategory({ categories: ["Food"] }, " Food ");
  assert.deepEqual(result.categories, ["Food"]);
});


test("inactive recurring templates stop producing new monthly entries", () => {
  const template = { id: "r-stop", type: "recurring", title: "Rent", amount: 9000, startDate: "2026-12-01", durationMonths: 0, active: false };
  assert.deepEqual(generateCurrentMonthEntries([template], [], new Date(2026, 11, 9, 12)), []);
});


test("Firestore subscription emits normalized data only after every collection loads", () => {
  const subscriptions = [];
  let emitted;
  const sdk = {
    collection: (_db, ...parts) => ({ path: parts.join("/") }),
    onSnapshot: (ref, onNext) => {
      subscriptions.push({ ref, onNext });
      return () => {};
    }
  };
  subscribeUserData({}, "uid-live", { onData: data => { emitted = data; } }, sdk);
  subscriptions.slice(0, 5).forEach(item => item.onNext({ docs: [] }));
  assert.equal(emitted, undefined);
  subscriptions[5].onNext({ docs: [] });
  assert.ok(emitted);
  assert.deepEqual(emitted.entries, []);
  assert.deepEqual(emitted.templates, []);
});


test("legacy expenses with a bank issuer are classified as credit-card expenses", () => {
  const migrated = migrateLegacyData({ entries: [{ id: "old-card", amount: 500, bank: "KBank" }, { id: "cash", amount: 20 }] });
  assert.equal(migrated.entries.find(x => x.id === "old-card").paymentMethod, "credit-card");
  assert.equal(migrated.entries.find(x => x.id === "cash").paymentMethod, "other");
});

test("credit-card candidates exclude ordinary expenses with the same bank field", () => {
  const source = { entries: [
    { id: "card", amount: 100, bank: "KBank", paymentMethod: "credit-card", dueDate: "2026-12-10", paid: false },
    { id: "other", amount: 100, bank: "KBank", paymentMethod: "other", dueDate: "2026-12-10", paid: false }
  ] };
  assert.deepEqual(getCardPaymentCandidates(source, "KBank", "2026-12").map(x => x.id), ["card"]);
});

test("expense creation rejects impossible calendar dates", () => {
  assert.throws(() => addExpense({ entries: [] }, {
    title: "Invalid", amount: 10, dueDate: "2026-02-30"
  }), /วันที่ไม่ถูกต้อง/);
});


test("cloud merge keeps the newer local edit and adds remote-only records", () => {
  const result = mergeCloudAndLocal(
    { entries: [{ id: "same", amount: 120, updatedAt: 20 }, { id: "local", amount: 50, updatedAt: 10 }] },
    { entries: [{ id: "same", amount: 100, updatedAt: 10 }, { id: "remote", amount: 70, updatedAt: 15 }] }
  );
  assert.equal(result.data.entries.find(x => x.id === "same").amount, 120);
  assert.equal(result.data.entries.find(x => x.id === "remote").amount, 70);
  assert.equal(result.data.entries.find(x => x.id === "local").amount, 50);
  assert.equal(result.needsUpload, true);
});

test("cloud merge prefers remote when its revision is newer", () => {
  const result = mergeCloudAndLocal(
    { entries: [{ id: "same", amount: 100, updatedAt: 10 }] },
    { entries: [{ id: "same", amount: 120, updatedAt: 20 }] }
  );
  assert.equal(result.data.entries[0].amount, 120);
  assert.equal(result.needsUpload, false);
});

test("Firestore diff only sends changed records and never deletes remote-only records", () => {
  const previous = { entries: [{ id: "a", amount: 10 }, { id: "b", amount: 20 }] };
  const next = { entries: [{ id: "a", amount: 15 }] };
  const diff = diffFirestoreCollections(previous, next);
  assert.deepEqual(diff.expenses, [{ id: "a", amount: 15 }]);
});


test("skipping an installment hides its generated unpaid occurrence but never skips a paid one", () => {
  const source = {
    templates: [{ id: "plan", type: "installment", totalMonths: 3, skippedNumbers: [] }],
    entries: [
      { id: "open", installmentKey: "plan:2", paid: false },
      { id: "paid", installmentKey: "plan:3", paid: true }
    ]
  };
  const result = skipInstallment(source, "plan", 2);
  assert.ok(result.entries.find(x => x.id === "open").deletedAt);
  assert.equal(result.templates[0].skippedNumbers.includes(2), true);
  assert.throws(() => skipInstallment(source, "plan", 3), /ชำระแล้ว/);
});


test("credit-card expense creation requires an issuer bank", () => {
  assert.throws(() => addExpense({ entries: [] }, {
    title: "Card expense", amount: 100, dueDate: "2026-12-09", kind: "credit", bank: ""
  }), /เลือกธนาคาร/);
});


test("legacy per-user browser storage migrates to v2 while preserving its source and stripping slip images", () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const values = new Map([["myExpenses.preview.v1.user.user-1", JSON.stringify({
    entries: [{ id: "legacy-local", amount: 20, bank: "KBank", slipImageDataUrl: "data:image/png;base64,secret" }],
    templates: [], cardPayments: [], transferPayments: []
  })]]);
  const mock = {
    getItem: key => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key)
  };
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: mock });
  try {
    const migrated = loadLocalData("user-1");
    assert.equal(migrated.entries[0].paymentMethod, "credit-card");
    assert.equal("slipImageDataUrl" in migrated.entries[0], false);
    assert.ok(values.has("myExpenses.v2.user.user-1"));
    assert.ok(values.has("myExpenses.preview.v1.user.user-1"), "legacy source must remain untouched");
  } finally {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else delete globalThis.localStorage;
  }
});


test("payment services reject impossible dates and invalid statement months", () => {
  const source = { entries: [{ id: "card", amount: 100, bank: "KBank", paymentMethod: "credit-card", dueDate: "2026-12-10", paid: false }] };
  assert.throws(() => createCardPayment(source, {
    issuer: "KBank", statementMonth: "2026-13", paidAt: "2026-12-20",
    paymentAmount: 100, expenseIds: ["card"]
  }), /รอบบิลไม่ถูกต้อง/);
  assert.throws(() => createTransferSlipPayment({ entries: [{ id: "a", amount: 10, paid: false }] }, {
    amount: 10, paidAt: "2026-02-30", expenseId: "a"
  }), /วันที่โอนไม่ถูกต้อง/);
});


test("credit-card payment cannot mark selected expenses paid when payment is lower than their total", () => {
  const source = { entries: [{ id: "a", amount: 100, bank: "KBank", paymentMethod: "credit-card", dueDate: "2026-12-10", paid: false }] };
  assert.throws(() => createCardPayment(source, {
    issuer: "KBank", statementMonth: "2026-12", paidAt: "2026-12-20",
    paymentAmount: 90, expenseIds: ["a"], confirmAmountDifference: true
  }), /ยอดชำระน้อยกว่า/);
});


test("unpaying one expense from a grouped card payment leaves other linked expenses paid and preserves history", () => {
  const source = {
    entries: [
      { id: "a", amount: 100, paid: true, paymentId: "p1" },
      { id: "b", amount: 200, paid: true, paymentId: "p1" }
    ],
    cardPayments: [{ id: "p1", expenseIds: ["a", "b"], status: "completed", paymentAmount: 300 }]
  };
  const result = unpayExpense(source, "a", "2026-12-09T00:00:00Z");
  assert.equal(result.entries.find(x => x.id === "a").paid, false);
  assert.equal("paymentId" in result.entries.find(x => x.id === "a"), false);
  assert.equal(result.entries.find(x => x.id === "b").paid, true);
  assert.deepEqual(result.cardPayments[0].expenseIds, ["a", "b"]);
  assert.deepEqual(result.cardPayments[0].unlinkedExpenseIds, ["a"]);
  assert.equal(result.cardPayments[0].status, "partially-reversed");
});

test("unpaying a transfer-slip item reverses only that link and keeps its payment record", () => {
  const source = {
    entries: [{ id: "a", paid: true, transferSlipId: "t1" }, { id: "b", paid: true }],
    transferPayments: [{ id: "t1", expenseIds: ["a"], status: "completed" }]
  };
  const result = unpayExpense(source, "a", "2026-12-09T00:00:00Z");
  assert.equal(result.entries.find(x => x.id === "a").paid, false);
  assert.equal(result.entries.find(x => x.id === "b").paid, true);
  assert.equal(result.transferPayments[0].status, "reversed");
  assert.deepEqual(result.transferPayments[0].expenseIds, ["a"]);
});


test("deleted recurring and installment templates never generate new entries", () => {
  const templates = [
    { id: "deleted-recurring", type: "recurring", title: "Old rent", amount: 100, startDate: "2026-12-01", durationMonths: 0, deletedAt: 1 },
    { id: "deleted-installment", type: "installment", title: "Old phone", amount: 100, startDate: "2026-12-01", totalMonths: 12, deletedAt: 1 }
  ];
  assert.deepEqual(generateCurrentMonthEntries(templates, [], new Date(2026, 11, 9, 12)), []);
});


test("installment plans reject fractional month counts instead of silently rounding", () => {
  assert.throws(() => addInstallmentPlan({ templates: [] }, {
    title: "Fractional", amount: 100, startDate: "2026-12-09", totalMonths: 3.5
  }), /จำนวนเต็ม/);
  assert.throws(() => skipInstallment({
    templates: [{ id: "p", type: "installment", totalMonths: 12, skippedNumbers: [] }],
    entries: []
  }, "p", 2.5), /ลำดับงวดไม่ถูกต้อง/);
});
