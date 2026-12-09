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
- `data/expense-service.js`: สร้างรายจ่าย รายการประจำ แผนผ่อน ปิดรายการประจำ ข้ามงวด และเพิ่มหมวดหมู่เอง

## Firestore collections เป้าหมาย
- `users/{uid}/expenses/{expenseId}`
- `users/{uid}/recurringTemplates/{templateId}`
- `users/{uid}/installmentPlans/{planId}`
- `users/{uid}/payments/{paymentId}`
- `users/{uid}/categories/{categoryId}`
- `users/{uid}/settings/{settingId}`

## ข้อจำกัดปัจจุบัน
- ยังไม่มี UI v2 ที่เชื่อมโมดูลเหล่านี้เข้าด้วยกัน
- ยังไม่ถือว่า cloud sync หลายอุปกรณ์, conflict handling, OCR integration หรือ mobile UX พร้อมใช้งาน
- Firebase Storage ไม่ได้เปิดใช้
- รูปสลิปต้องประมวลผลผ่าน `processSlipImage()` และไม่ถูกบันทึกลง localStorage, Firestore, Storage หรือ Backup; ตัว OCR ใช้ไฟล์ในเบราว์เซอร์และโหลดเฉพาะ engine/language data จาก CDN
- ข้อมูล Firestore เดิมยังคงอยู่และไม่มีการรัน reset
- Production และ branch `main` ไม่ถูกแก้ไขโดยงาน v2

## ทดสอบ
รัน `npm test` ด้วย Node.js 20 ขึ้นไป
