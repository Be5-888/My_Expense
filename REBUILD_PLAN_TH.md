# My Expenses v2 — แผนและเกณฑ์การพัฒนา

เริ่มพัฒนาบน branch `rebuild/my-expenses-v2` แยกจาก `main` เพื่อไม่กระทบเว็บที่ใช้งานจริง

## ขอบเขตที่ผู้ใช้ยืนยันล่าสุด
- **พักการลบข้อมูลเดิมทั้งหมด**: ห้ามรันสคริปต์ reset และห้ามลบ/แก้ไข Firestore เดิม
- เก็บ Firebase Authentication users และข้อมูลรายจ่ายเดิมไว้
- Firebase Storage ยังไม่เปิดใช้ เนื่องจากมีค่าใช้จ่าย
- รูปสลิปใช้ชั่วคราวสำหรับ OCR/ตรวจสอบเท่านั้น เมื่อเสร็จหรือยกเลิกต้องปล่อย File/Object URL และเคลียร์ input; ห้ามบันทึกรูปลง localStorage, IndexedDB, Firestore, Storage หรือ Backup
- Backup เก็บเฉพาะข้อมูลรายการและ metadata ที่จำเป็น ไม่รวมไฟล์รูปหรือ Base64 ใด ๆ
- ไม่ deploy production หรือ merge เข้า main จนกว่าระบบจะผ่านการทดสอบและผู้ใช้อนุมัติ

## สถานะจริง
- มี schema/migration, local-store แยกตาม UID, backup parser และ Firestore mapping เบื้องต้นใน `v2/data/`
- มี automated tests สำหรับ schema, migration, backup และ mapping
- มี UI v2 เชื่อมโมดูลหลักและ Firebase Authentication/Firestore collections แล้วบน branch แยก
- เพิ่ม static checks และ Playwright E2E: migration legacy Cloud/Local โดยไม่ลบต้นฉบับ, multi-tab sync mock, offline/online recovery mock, account isolation, recurring/installment, slip OCR flow mock, card payment, Backup/Restore, mobile/desktop layout
- CI ล่าสุดผ่าน Unit tests 45 รายการ, static UI/module checks, Playwright E2E บน Chromium + WebKit mobile smoke, และ Firestore Rules Emulator tests (เจ้าของอ่าน/เขียนได้; ข้าม UID และ anonymous ถูกปฏิเสธ)
- ยังต้องยืนยันว่า Firebase Rules ที่ Publish ในโปรเจกต์จริงตรงกับไฟล์ใน repo, ทดสอบ Firebase Auth/Firestore โปรเจกต์จริง, OCR กับสลิปธนาคารจริง, network offline/online จริง และ Safari บน iPhone จริงก่อน Production
- Firestore เดิมยังไม่ถูกลบ; Production ยังไม่เปลี่ยน

## เป้าหมายระบบ
- บันทึกเฉพาะรายจ่าย
- แยกข้อมูลผู้ใช้ทุกคนด้วย Firebase UID และ Security Rules
- แยก Firestore collections ตามชนิดข้อมูล ไม่เก็บทุกอย่างใน document เดียว
- มี schemaVersion และ migration ที่ไม่ทำให้ประวัติเดิมสูญหาย
- ซิงค์หลายอุปกรณ์พร้อมจัดการ offline และ conflict อย่างชัดเจน
- Backup/Restore JSON แยกจาก Cloud Sync และไม่เก็บรูปสลิป
- รายการประจำสร้างตั้งแต่วันเริ่มต้นไปข้างหน้าเท่านั้น มีวันสิ้นสุดหรือไม่สิ้นสุด
- รายการผ่อนแยกจากรายการประจำ แสดงงวดปัจจุบัน/จำนวนงวดทั้งหมด
- หมวดหมู่เป็น dropdown และเพิ่มเองได้
- ตัวเลือกธนาคาร/ผู้ออกบัตรค้นหาได้และเหมาะกับหน้าจอมือถือ
- ชำระบัตรเครดิตแบบยอดรวม: ผู้ใช้เลือกค่าใช้จ่ายเอง รายการที่ไม่เลือกยังค้างชำระ; รองรับ partial payment และการย้อนสถานะโดยรักษาประวัติ
- OCR ช่วยอ่านยอด ไม่ยืนยันธุรกรรม; ถ้ามีหลายรายการยอดตรงกันต้องให้ผู้ใช้เลือกเอง

## ลำดับการทำงาน
1. ทำ schema, validation และ migration ให้ปลอดภัย
2. ทำ temporary slip processing lifecycle และ OCR adapter โดยไม่ persist รูป
3. ทำ local-first repository และ Firestore sync แยก collection ตาม UID
4. ทำ UI สำหรับรายการปกติ/ประจำ/ผ่อน/ชำระบัตร/จับคู่สลิป
5. ทำ backup/restore ที่กรองข้อมูลรูปทุกกรณี
6. เพิ่ม security rules, account switching, offline และ conflict tests
7. ทดสอบ iPhone Safari และ Windows browser
8. ตรวจ performance, bundle size, accessibility, error handling และ lean code
9. เปิด preview ให้ผู้ใช้ทดสอบ; production deploy หลังผู้ใช้อนุมัติเท่านั้น

## เกณฑ์ก่อนพร้อมใช้งาน
- ไม่มีการเก็บรูปสลิปถาวรในทุกช่องทาง
- ไม่มีข้อมูลข้ามบัญชีรั่วไหล และเปลี่ยนบัญชีแล้วไม่เห็นข้อมูลบัญชีก่อนหน้า
- reload/offline/online/หลายอุปกรณ์ไม่ทำให้ข้อมูลหายหรือเขียนทับเงียบ ๆ
- Backup/Restore ใช้ได้จริงและไม่บรรจุรูป
- partial credit-card payment ทำเครื่องหมายเฉพาะรายการที่ผู้ใช้เลือก
- OCR หลาย match ต้องให้ผู้ใช้เลือก
- tests และ build ผ่าน; ทดสอบบน iPhone/Windows แล้ว
- production/main ไม่เปลี่ยนโดยไม่ได้รับอนุญาต
