# My Expenses v2 — โครงสร้างใหม่

โฟลเดอร์นี้พัฒนาแยกจากเว็บที่ใช้งานจริง และยังไม่ถูกนำขึ้น Production

## สิ่งที่เริ่มวางไว้
- data/schema.js: โครงสร้างข้อมูลเวอร์ชันใหม่และตัวแปลงข้อมูลจากรูปแบบเดิม
- data/local-store.js: เก็บข้อมูลแยกตาม Firebase UID บนอุปกรณ์
- data/backup.js: ส่งออก/อ่านไฟล์สำรอง JSON และรองรับไฟล์สำรองรูปแบบเดิม
- data/firestore-store.js: ชั้นเชื่อม Firestore ที่จำกัด path ไว้ใต้ users/{uid}

## โครงสร้าง Firestore เป้าหมาย
- users/{uid}/expenses/{expenseId}
- users/{uid}/recurringTemplates/{templateId}
- users/{uid}/installmentPlans/{planId}
- users/{uid}/payments/{paymentId}
- users/{uid}/categories/{categoryId}
- users/{uid}/settings/{settingId}

## ข้อจำกัดช่วงนี้
- ยังไม่ใช้ Firebase Storage เพราะต้องการพักบริการที่อาจมีค่าใช้จ่าย
- รูปสลิปจึงยังไม่ซิงค์ข้ามอุปกรณ์; ต้องเก็บไว้ในเครื่องหรือรวมในไฟล์ Backup ก่อน
- ห้ามนำไฟล์ในโฟลเดอร์นี้ขึ้น Production จนกว่าจะเชื่อมกับ UI และทดสอบการซิงค์หลายอุปกรณ์ การลบรายการ และการกู้คืนครบ
- การรีเซ็ต Firestore เดิมยังไม่ได้ดำเนินการ
