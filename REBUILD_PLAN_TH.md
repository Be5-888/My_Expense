# My Expenses v2 — แผนปรับระบบใหม่

เอกสารนี้เป็นเกณฑ์การทำงานสำหรับการปรับระบบใหม่ โดยเริ่มจาก branch `rebuild/my-expenses-v2` ซึ่งแยกจาก `main` เพื่อไม่กระทบเว็บที่กำลังใช้งาน

## ขอบเขตการรีเซ็ตที่ผู้ใช้ยืนยัน
- เก็บ Firebase Authentication users ไว้ทั้งหมด
- ลบข้อมูลรายจ่ายเดิมของทุกบัญชีใน Firestore
- ล้างข้อมูลเก่าที่ค้างใน localStorage/IndexedDB ของอุปกรณ์เดิมเมื่อผู้ใช้เปิดรุ่นใหม่และยืนยันตัวตนแล้ว
- ห้ามลบ Firebase Authentication users
- ห้าม deploy รุ่นที่ล้างข้อมูลก่อนระบบใหม่ผ่านการทดสอบ

หมายเหตุ: การลบ Firestore ข้ามทุกบัญชีต้องใช้สิทธิ์ Firebase Admin/Console หรือสคริปต์ที่รันด้วย Admin SDK นอกเว็บแอป ไม่สามารถทำอย่างปลอดภัยผ่าน Firebase Web SDK ของผู้ใช้ทั่วไปได้ และ repository นี้ไม่มีสิทธิ์ Admin ดังกล่าว จึงยังไม่มีการลบข้อมูลจริงเกิดขึ้น

## สถานะการดำเนินงาน ณ 9 ธ.ค. 2026
- สร้างโครงสร้างข้อมูล v2, local store แยกตาม UID, backup/restore JSON และ Firestore adapter/mapping เบื้องต้นไว้ใน `v2/data/`
- เพิ่ม automated tests สำหรับ schema, migration, backup และ mapping; GitHub Actions กำลังตรวจสอบ
- ยังไม่ได้เชื่อม data layer เข้ากับหน้าจอหลัก และยังไม่ถือว่า sync หลายอุปกรณ์พร้อมใช้งาน
- Firebase Storage พักไว้ก่อนตามที่ผู้ใช้แจ้ง; รูปสลิปยังไม่ซิงค์ข้ามอุปกรณ์ แต่จะต้องอยู่ใน local backup
- Firestore เดิมยังไม่ถูกลบ และ Production ยังไม่เปลี่ยน

## เป้าหมายโครงสร้างข้อมูล
- แยกข้อมูลตาม Firebase UID: `users/{uid}/...`
- ใช้ collections แยกตามชนิดข้อมูล ไม่เก็บข้อมูลทั้งหมดใน Firestore document เดียว
- เพิ่ม `schemaVersion` และ migration แบบมีขั้นตอน
- ใช้ transaction / updatedAt / revision เพื่อป้องกันการเขียนทับข้อมูลจากหลายอุปกรณ์
- รูปสลิปเก็บในอุปกรณ์และรวมในไฟล์ Backup ในระยะที่ยังไม่เปิด Storage
- หากภายหลังเปิด Storage ค่อยย้ายไฟล์แนบไปเก็บด้วย path ที่มี UID และ ID ของรายการ
- Firestore เก็บ metadata และ Storage path เมื่อมี Storage เท่านั้น
- สำรอง/กู้คืนเป็นไฟล์ที่รวมข้อมูลและรูปสลิปในเครื่อง

## Collections ที่ต้องรองรับ
- `users/{uid}/expenses/{expenseId}`
- `users/{uid}/recurringTemplates/{templateId}`
- `users/{uid}/installmentPlans/{planId}`
- `users/{uid}/payments/{paymentId}`
- `users/{uid}/categories/{categoryId}`
- `users/{uid}/settings/{documentId}`

## กติกาสำคัญของข้อมูล
- รายการประจำสร้างเฉพาะงวดตั้งแต่วันที่เริ่มต้นปัจจุบันไปข้างหน้า ไม่สร้างย้อนหลัง
- รายการผ่อนแยกจากรายการประจำ และเก็บลำดับงวด/จำนวนงวดทั้งหมด
- การจ่ายบัตรเครดิตต้องเลือกค่าใช้จ่ายเอง รายการที่ไม่ได้เลือกต้องค้างจ่าย
- การยกเลิกสถานะจ่ายต้องถอดความสัมพันธ์เฉพาะรายการนั้น ไม่ลบประวัติการชำระโดยไม่จำเป็น
- OCR เป็นตัวช่วยอ่านข้อมูล ไม่ยืนยันธุรกรรมจากธนาคาร และต้องให้ผู้ใช้ตรวจ/เลือกก่อนบันทึก
- หาก OCR พบหลายรายการที่ยอดตรงกัน ห้ามเลือกให้อัตโนมัติ

## ลำดับการทำงาน
1. ออกแบบ schema, migration และ security rules
2. สร้าง persistence layer แบบ local-first และ cloud sync ที่รองรับหลายอุปกรณ์
3. ทำระบบ backup/restore แบบรวมข้อมูลและรูปสลิปที่อยู่ในเครื่อง (ไม่ใช้ Storage)
4. ย้าย UI และฟีเจอร์ที่ใช้งานได้เข้าสู่ architecture ใหม่
5. เชื่อม Firestore sync แบบแยก collection พร้อมจัดการการลบและ conflict หลายอุปกรณ์
6. เพิ่ม automated checks และทดสอบสถานการณ์ offline, concurrent edits, account switching
7. ทดสอบบน iPhone Safari และ Windows browser
8. หากต้องการ sync รูปสลิปข้ามอุปกรณ์ ค่อยพิจารณา Firebase Storage ภายหลัง
9. ทำขั้นตอน reset Firestore โดย Admin หลังระบบใหม่ผ่านการทดสอบและยืนยัน backup
10. Deploy ไปยัง GitHub Pages หลังผ่านการทดสอบเท่านั้น

## เกณฑ์ก่อนเผยแพร่
- ไม่มีข้อมูลข้ามบัญชีรั่วไหล
- เปลี่ยนบัญชีแล้วไม่เห็นข้อมูลบัญชีก่อนหน้า
- ข้อมูลไม่หายเมื่อ reload, offline/online, เปลี่ยนอุปกรณ์ หรืออัปเดตเวอร์ชัน
- conflict จากหลายอุปกรณ์ไม่ทำให้รายการหายหรือถูกเขียนทับเงียบ ๆ
- backup/restore กู้คืนข้อมูลและรูปสลิปได้
- service worker ไม่เสิร์ฟไฟล์เก่าหลัง deploy
- การล้างข้อมูลเดิมไม่ลบบัญชีสมาชิก
