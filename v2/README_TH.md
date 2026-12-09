# My Expenses v2 — โครงสร้างใหม่

โฟลเดอร์นี้พัฒนาแยกจากเว็บที่ใช้งานจริง และยังไม่ถูกนำขึ้น Production

## โมดูลที่มีอยู่
- `data/schema.js`: schema version, normalization และ migration
- `data/local-store.js`: local storage แยกตาม Firebase UID และกรองข้อมูลรูปก่อนบันทึก
- `data/backup.js`: export/import JSON รองรับไฟล์เก่า และกรองรูป/Blob URL ออกจาก Backup
- `data/firestore-store.js`: Firestore adapter จำกัด path ใต้ `users/{uid}` และรวม snapshot จากทุก collection เป็น data model เดียว
- `data/firestore-mapping.js`: แปลงข้อมูลเป็น collections และไม่ restore รูปสลิป
- `data/temporary-slip.js`: จัดการอายุ File/Object URL ระหว่าง OCR พร้อมล้าง input และ preview
- `data/slip-ocr.js`: OCR ภาษาไทย/อังกฤษในเบราว์เซอร์ด้วย Tesseract.js และแยกยอดเงินเป็น candidate โดยไม่เลือกหรือจับคู่ให้อัตโนมัติ
- `data/recurrence.js`: สร้างรายการประจำเฉพาะวันที่ยังไม่ผ่าน และสร้างงวดผ่อนพร้อมลำดับงวด/จำนวนงวด
- `data/payments.js`: จัดสรรการชำระบัตรเครดิตเฉพาะรายการที่เลือก รองรับชำระบางส่วนและการย้อนรายการโดยเก็บประวัติ
- `data/sync-merge.js`: รวมข้อมูล Cloud/Local โดยเลือก revision ที่ใหม่กว่าและส่งเฉพาะรายการที่เปลี่ยน เพื่อลดการเขียนทับข้อมูลจากอุปกรณ์อื่น
- `data/expense-service.js`: สร้างรายจ่าย รายการประจำ แผนผ่อน ปิดรายการประจำ ข้ามงวด และเพิ่มหมวดหมู่เอง

## Firestore collections เป้าหมาย
- `users/{uid}/expenses/{expenseId}`
- `users/{uid}/recurringTemplates/{templateId}`
- `users/{uid}/installmentPlans/{planId}`
- `users/{uid}/payments/{paymentId}`
- `users/{uid}/categories/{categoryId}`
- `users/{uid}/settings/{settingId}`

## สถานะ UI และการทดสอบ
- `index.html`: มี UI สำหรับเข้าสู่ระบบ รายจ่าย รายการประจำ/ผ่อน ชำระบัตรเครดิต OCR สลิป ประวัติ และ Backup/Restore
- เชื่อม Firebase Authentication และ Firestore collections แยกตาม UID; มีการตรวจ snapshot จากทุก collection และย้ายข้อมูลเดิมจาก `previewData/main` / `appData/main` และ localStorage v1 ต่อ UID โดยไม่ลบเอกสาร/คีย์ต้นทาง
- มี static UI checks เพิ่มเติมใน `scripts/check-v2.mjs`; ต้องผ่าน CI ก่อนถือว่าผ่าน
- CI ล่าสุดผ่าน Unit tests 45 รายการ, static UI/module checks, Playwright E2E แบบ full flow บน Chromium และ WebKit mobile smoke: login, legacy Cloud + Local migration, account switching race, รายจ่าย, รายการประจำ/ผ่อน, OCR mock ทั้งยอดเดียว/หลายยอด/อ่านไม่สำเร็จ, เลือกจับคู่เอง, partial card payment, ยกเลิกชำระรายรายการโดยเก็บประวัติ, history, Backup/Restore, UID isolation, cross-tab sync mock, offline/online recovery mock และ layout มือถือ/เดสก์ท็อป
- Firestore Rules Emulator tests ผ่าน: UID เจ้าของอ่าน/เขียนได้; ผู้ใช้อื่นและ anonymous ถูกปฏิเสธ
- `npm test` รวม unit tests, static checks, Playwright E2E และ Firestore Rules Emulator (`firebase emulators:exec`)
- ยังไม่ได้ทดสอบกับ Firebase project จริง/Rules ที่ Publish แล้ว, OCR บนสลิปธนาคารจริง, iPhone Safari จริง หรือ network offline จริง; ต้องทดสอบภายนอก CI ก่อนเปิดใช้งาน Production
- Firebase Storage ไม่ได้เปิดใช้
- รูปสลิปต้องประมวลผลผ่าน `processSlipImage()` และไม่ถูกบันทึกลง localStorage, Firestore, Storage หรือ Backup; ตัว OCR ใช้ไฟล์ในเบราว์เซอร์และโหลดเฉพาะ engine/language data จาก CDN
- ข้อมูล Firestore เดิมยังคงอยู่และไม่มีการรัน reset
- Production และ branch `main` ไม่ถูกแก้ไขโดยงาน v2

## ทดสอบ
รัน `npm test` ด้วย Node.js 20 ขึ้นไป
