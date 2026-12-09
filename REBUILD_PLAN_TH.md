# My Expenses v2 — แผนปรับระบบใหม่

เอกสารนี้เป็นเกณฑ์การทำงานสำหรับการปรับระบบใหม่ โดยเริ่มจาก branch `rebuild/my-expenses-v2` ซึ่งแยกจาก `main` เพื่อไม่กระทบเว็บที่กำลังใช้งาน

## ขอบเขตการรีเซ็ตที่ผู้ใช้ยืนยัน
- เก็บ Firebase Authentication users ไว้ทั้งหมด
- ลบข้อมูลรายจ่ายเดิมของทุกบัญชีใน Firestore
- ล้างข้อมูลเก่าที่ค้างใน localStorage/IndexedDB ของอุปกรณ์เดิมเมื่อผู้ใช้เปิดรุ่นใหม่และยืนยันตัวตนแล้ว
- ห้ามลบ Firebase Authentication users
- ห้าม deploy รุ่นที่ล้างข้อมูลก่อนระบบใหม่ผ่านการทดสอบ

หมายเหตุ: การลบ Firestore ข้ามทุกบัญชีต้องใช้สิทธิ์ Firebase Admin/Console หรือสคริปต์ที่รันด้วย Admin SDK นอกเว็บแอป ไม่สามารถทำอย่างปลอดภัยผ่าน Firebase Web SDK ของผู้ใช้ทั่วไปได้ และ repository นี้ไม่มีสิทธิ์ Admin ดังกล่าว จึงยังไม่มีการลบข้อมูลจริงเกิดขึ้น

## เป้าหมายโครงสร้างข้อมูล
- แยกข้อมูลตาม Firebase UID: `users/{uid}/...`
- ใช้ collections แยกตามชนิดข้อมูล ไม่เก็บข้อมูลทั้งหมดใน Firestore document เดียว
- เพิ่ม `schemaVersion` และ migration แบบมีขั้นตอน
- ใช้ transaction / updatedAt / revision เพื่อป้องกันการเขียนทับข้อมูลจากหลายอุปกรณ์
- เก็บรูปสลิปใน Firebase Storage โดย path ต้องมี UID และ ID ของรายการ
- Firestore เก็บ metadata และ Storage path เท่านั้น
- สำรอง/กู้คืนเป็น archive ที่รวมข้อมูลและรูปสลิป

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
3. เพิ่ม Firebase Storage สำหรับภาพสลิป
4. ทำระบบ backup/restore แบบรวมไฟล์แนบ
5. ย้าย UI และฟีเจอร์ที่ใช้งานได้เข้าสู่ architecture ใหม่
6. เพิ่ม automated checks และทดสอบสถานการณ์ offline, concurrent edits, account switching
7. ทดสอบบน iPhone Safari และ Windows browser
8. ทำขั้นตอน reset Firestore โดย Admin หลังยืนยัน backup/ขอบเขตข้อมูลอีกครั้ง
9. Deploy ไปยัง GitHub Pages หลังผ่านการทดสอบเท่านั้น

## เกณฑ์ก่อนเผยแพร่
- ไม่มีข้อมูลข้ามบัญชีรั่วไหล
- เปลี่ยนบัญชีแล้วไม่เห็นข้อมูลบัญชีก่อนหน้า
- ข้อมูลไม่หายเมื่อ reload, offline/online, เปลี่ยนอุปกรณ์ หรืออัปเดตเวอร์ชัน
- conflict จากหลายอุปกรณ์ไม่ทำให้รายการหายหรือถูกเขียนทับเงียบ ๆ
- backup/restore กู้คืนข้อมูลและรูปสลิปได้
- service worker ไม่เสิร์ฟไฟล์เก่าหลัง deploy
- การล้างข้อมูลเดิมไม่ลบบัญชีสมาชิก
