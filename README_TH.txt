My Expenses — Cloud Auth Pilot (ระยะทดลองเชื่อมบัญชีและซิงค์)

ไฟล์นี้ต่อยอดจาก PWA รุ่นเดิม โดยคง localStorage key `myExpenses.v1` ไว้ และเพิ่ม Firebase Email/Password Authentication กับ Firestore Cloud Sync เบื้องต้น

สิ่งที่ทำได้ในรุ่นนี้
- สมัครสมาชิกด้วยอีเมล/รหัสผ่าน
- เข้าสู่ระบบ / ออกจากระบบ / ขอรีเซ็ตรหัสผ่าน
- แยกข้อมูล Cloud ตาม Firebase UID ที่ users/{uid}/appData/main
- รับการเปลี่ยนแปลงจาก Cloud แบบ real-time
- ข้อมูลเดิมใน localStorage ไม่ถูกลบทิ้งโดยอัตโนมัติ
- เมื่อ Cloud ยังไม่มีข้อมูล จะถามก่อนอัปโหลดข้อมูลเดิม
- เมื่อพบข้อมูลทั้งในเครื่องและ Cloud ในการโหลดครั้งแรก จะรวมรายการโดยใช้ id เป็นตัวแยก
- ส่งออก/นำเข้า JSON ยังอยู่ในเมนูจัดการข้อมูล

Firebase project ที่ตั้งค่าไว้ในไฟล์
- projectId: my-expenses-tarr
- ใช้ Firebase JS SDK ผ่าน CDN

สิ่งที่ยังไม่ใช่/ยังไม่เสร็จ
- นี่เป็น Cloud Auth Pilot ไม่ใช่แอป My Expenses รุ่นสุดท้าย
- ข้อมูลปัจจุบันถูกเก็บรวมใน Firestore document เดียวต่อผู้ใช้ มีเพดานขนาดเอกสาร 1 MiB; โค้ดจะเตือนเมื่อ payload เกินประมาณ 850 KB
- การเขียนจากหลายอุปกรณ์พร้อมกันยังไม่มี conflict resolution ที่สมบูรณ์ จึงควรทดลองทีละอุปกรณ์ก่อน ห้ามใช้เป็นแหล่งข้อมูลจริงเพียงชุดเดียวในระยะนี้
- ยังไม่ได้ทำ IndexedDB sync queue/offline merge แบบสมบูรณ์
- ยังไม่ได้ทำ schema ใหม่สำหรับ recurring master/occurrences, installments, banks/cards, custom categories, OCR/slip attachments, consolidated/partial card payments
- ยังไม่ได้เพิ่ม Firebase Storage สำหรับภาพสลิป
- ยังไม่ได้ทำ full backup archive ที่รวมภาพสลิป
- ไม่ได้ migrate ข้อมูลจริงขึ้น Cloud จนกว่าผู้ใช้จะยืนยันในหน้าจอ

ขั้นตอนติดตั้ง
1. Deploy โฟลเดอร์นี้ไปยัง GitHub Pages (ใช้ URL เดิมได้หลังสำรองไฟล์เดิมไว้)
2. Firebase Console > Authentication > Settings > Authorized domains: เพิ่ม hostname ของ GitHub Pages เช่น YOUR-USERNAME.github.io (ไม่ต้องใส่ https:// หรือ path)
3. Firebase Console > Firestore Database > Rules: นำเนื้อหา firestore.rules ไปวางแล้ว Publish
4. เปิด URL แอปผ่าน HTTPS แล้วสมัครบัญชีทดสอบ
5. ก่อนย้ายข้อมูลเดิม ให้เปิดเมนู จัดการข้อมูล > ส่งออกไฟล์สำรอง เก็บ JSON ไว้ก่อน
6. เข้าสู่ระบบ แล้วอ่านข้อความยืนยันการอัปโหลด/รวมข้อมูลอย่างระมัดระวัง
7. ทดสอบด้วยข้อมูลจำลองก่อน ห้ามนำข้อมูลสำคัญเพียงชุดเดียวขึ้นระบบทดลอง

ข้อควรระวังด้านข้อมูล
- Firebase Web API Key ใน index.html เป็นค่าระบุโปรเจกต์ ไม่ใช่รหัสผ่าน แต่ควรตั้ง API restrictions ตามบริการที่ใช้
- ห้ามเผยแพร่ Service Account private key หรือ credentials ฝั่ง Admin ในเว็บแอป
- Firestore Rules เป็นขอบเขตความปลอดภัยหลัก ห้ามเปิด read/write เป็น true สำหรับทุกคน
- การนำเข้า JSON จะ merge ตาม id ไม่ได้ลบข้อมูลเดิม
- ข้อมูล localStorage เดิมยังอยู่บนอุปกรณ์เดิม หากต้องการย้ายเครื่อง ให้ส่งออก JSON ก่อน

หมายเหตุ
แอปนี้ยังคง UI/โครงสร้างรายการของรุ่นเก่าเพื่อทดสอบ Authentication และ Cloud path เท่านั้น ฟีเจอร์ที่ตกลงเพิ่มเติมทั้งหมดต้องพัฒนาต่อบน schema ที่แยก collection และมี migration/versioning อย่างปลอดภัยก่อนใช้งานจริง
