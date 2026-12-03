# คู่มือใช้งานระบบสวนส้ม และคู่มือข้อมูล TiDB

**คู่มือสำหรับผู้ใช้ทั้ง 3 Role และผู้ดูแลฐานข้อมูล**  
ปรับปรุงตามหน้าเว็บ, Backend และการตรวจระบบ ณ 3 ธันวาคม 2026

> **ความปลอดภัย:** อย่าบันทึกรหัสผ่าน, `TIDB_PASSWORD`, `APP_USERS_JSON`, session token หรือไฟล์ `.env` ลง SQL, เอกสาร, ภาพหน้าจอ หรือ Git หากรหัสผ่านเคยถูกส่งในแชต ให้เปลี่ยนก่อนใช้ระบบจริง

## สารบัญ

1. เริ่มใช้งานและตรวจการเชื่อมต่อ
2. Role และสิทธิ์เข้าแต่ละหน้า
3. คู่มือทุกหน้า
4. ขั้นตอนงานหลัก (Flowchart)
5. Backend และการซิงค์ข้อมูล
6. พจนานุกรมตาราง TiDB
7. SQL สำหรับตรวจรายการ
8. ขั้นตอนทดสอบการบันทึกจริง
9. ข้อควรระวังและการแก้ปัญหา

## 0. สรุปสถานะระบบและสิ่งที่ยังต้องยืนยัน

### ผลตรวจล่าสุด ณ 3 ธันวาคม 2026

| การตรวจ | ผล | ขอบเขตที่ยืนยัน |
|---|---|---|
| Node unit tests (`node --test`) | ผ่าน 59/59 | รวม unit tests ฝั่ง frontend และ backend |
| Backend tests (`npm --prefix backend test`) | ผ่าน 33/33 (เป็นส่วนหนึ่งของ 59 ข้อด้านบน) | Auth, validation, projection, stock ledger, cash-basis และสิทธิ์ โดยใช้ test doubles |
| Playwright E2E | ผ่าน 8/8, ไม่มี skip | Login/Logout/timeout, Role/navigation, ลูกค้ากับ mock API, filter วัน, attribution ผู้สร้าง และบอร์ดข้อมูลหนาแน่น |
| Lint / production build | ผ่าน | ESLint และ Vite build ในเครื่อง |
| Production health | Vercel และ Render ตอบ HTTP 200 | Backend รายงาน `status: ok`; Health ตรวจ `SELECT 1` กับฐานข้อมูลเท่านั้น |
| Production API แบบไม่ Login | ได้ HTTP 401 | session และ customer-state ไม่อนุญาตการอ่านโดยไม่มี session |

**ข้อสรุป:** ระบบทำงานและชุดตรวจอัตโนมัติที่มีผ่าน แต่ยังไม่มีหลักฐานยืนยันว่า CRUD ทุกหน้าจอใน production ใช้งานได้ครบทุก Role ในการตรวจรอบนี้ เพราะ E2E ใช้ mock และไม่ได้สร้าง/แก้ข้อมูลจริงใน TiDB เพื่อหลีกเลี่ยงผลกระทบต่อข้อมูลร้าน ผลการทดสอบ API/TiDB วันที่ 1 ธันวาคมที่บันทึกในคู่มือทดสอบเป็นผลในอดีต ไม่ใช่การทดสอบซ้ำวันนี้

### งานที่ควรปิดก่อนระบุว่า “พร้อมใช้งานครบทุกด้าน”

1. ทดสอบ CRUD end-to-end ทุกโมดูลใน staging ที่แยกจากฐานจริง พร้อมตรวจ snapshot, ตาราง ERP และ rollback/cleanup
2. จำกัดข้อมูลที่ Role อ่านได้: ปัจจุบัน Role ที่ Login แล้วอ่าน snapshot เต็มผ่าน `GET /api/customer-state` และ `GET /api/state` ได้ และ `GET /api/customers` ก็ยังไม่กรองตาม Role แม้เมนูจะซ่อน
3. เพิ่ม/เชื่อมหน้าจัดการบัญชีจริง: ช่องรหัสผ่านใน Settings ปัจจุบันไม่เปลี่ยนรหัสใน `users`; การจัดการบัญชีจริงมี API สำหรับ Admin แต่ UI ยังไม่มี
4. เพิ่มหน้าจัดการ harvest forecasts หากต้องการให้ Admin ทำงานนี้จาก UI; ปัจจุบันมี API แต่ไม่มีหน้า UI
5. ตัดสินใจและยืนยัน flow เครดิตเคลม/คืนเงินให้ครบ: คู่มือระบุว่า UI ยังไม่มีการเพิ่มเครดิตเคลมเข้ายอดลูกค้า และการคืนเงินจากเคลมไม่ใช่ขั้นตอนจ่ายเงินจริงในหน้าดังกล่าว
6. ทำ staging test สำหรับ backup/restore, การหมดอายุ session, realtime หลายเครื่อง และการทำงานเมื่อ API/TiDB ขัดข้องก่อน Go-live

รายละเอียดความหมายของทุกคอลัมน์และการเชื่อมกับหน้าเว็บอยู่ใน [พจนานุกรมฐานข้อมูลฉบับเต็ม](./docs/DATABASE_DICTIONARY_TH.md)

## 1. เริ่มใช้งานและตรวจการเชื่อมต่อ

1. เปิด `https://bell-orange-farm-frontend.vercel.app/`
2. เข้าระบบด้วยบัญชีที่ได้รับจากผู้ดูแล ระบบจะพาไปหน้าแรกตาม Role
3. หน้าเว็บตรวจ session ที่ `/api/auth/session` แล้วโหลดข้อมูลระบบจาก Backend ก่อนแสดงเมนู
4. ทำรายการแล้วรอข้อความ “กำลังบันทึกข้อมูลลงฐานข้อมูล...” หายไป ตรวจว่าไม่มีแถบแจ้งข้อผิดพลาดการซิงค์
5. รีเฟรชหน้าเพื่อยืนยันว่ารายการยังแสดงอยู่
6. เครื่องที่ใช้ร่วมกันควรกดออกจากระบบทุกครั้ง

ก่อนทดสอบข้อมูลจริง ตรวจ `https://bell-orange-farm-frontend.onrender.com/api/health` และ `https://bell-orange-farm-frontend.vercel.app/api/health` ให้ตอบ HTTP 200 หากขึ้น `Backend ไม่ตอบกลับภายใน 12 วินาที`, ไม่ตอบ 200, หรือหน้าแจ้ง sync error อย่ากดบันทึกซ้ำหลายครั้ง ให้ตรวจสถานะ Deploy และ Logs ใน Render ก่อน

## 2. Role และสิทธิ์เข้าแต่ละหน้า

หน้าเว็บจริงใช้เมนูและการสลับหน้าภายในเพื่อกรองตาม Role; Backend ตรวจ Role ซ้ำใน API ที่รองรับสิทธิ์แยก การซ่อนเมนูเป็นข้อจำกัดการใช้งาน ไม่ใช่ขอบเขตความลับของข้อมูล

| หน้า | Admin | Order taker | Staff |
|---|:---:|:---:|:---:|
| จอทีวีโรงแพ็ค | ✓ | ✓ | ✓ |
| สรุปยอดแพ็ค | ✓ | ✓ | ✓ |
| รับออเดอร์ | ✓ | ✓ | ✓ |
| ออเดอร์รายวัน | ✓ | ✓ | ✓ |
| พรีออเดอร์ | ✓ | ✓ | ✓ |
| โยกส้มระหว่างบิล | ✓ | — | ✓ |
| เคลมสินค้า | ✓ | ✓ | ✓ |
| ประวัติบิล | ✓ | — | — |
| ภาพรวมสต็อก | ✓ | ✓ | ✓ |
| รับส้มเข้าคลัง | ✓ | — | — |
| ส่งออกและคืนตะกร้า | ✓ | — | — |
| ตรวจนับสต็อก | ✓ | — | — |
| แคตตาล็อกสินค้า | ✓ | — | — |
| สร้างสินค้า | ✓ | — | — |
| ตั้งราคาขาย | ✓ | — | — |
| ลูกหนี้และเจ้าหนี้ | ✓ | — | — |
| วิเคราะห์ยอดขาย | ✓ | — | — |
| ทะเบียนลูกค้า | ✓ | ✓ | — |
| ตั้งค่าระบบ | ✓ | — | — |

หน้าแรก: Admin → วิเคราะห์ยอดขาย, Order taker → รับออเดอร์, Staff → จอทีวีโรงแพ็ค

ผลตรวจหน้าเว็บจริงด้วยบัญชีทั้ง 3 Role เมื่อ 1 ธันวาคม 2026: Admin เห็นหมวดสินค้า/การเงิน/ระบบและฟังก์ชันคลัง, Order taker เห็นทะเบียนลูกค้าแต่ไม่เห็นสินค้า/การเงิน/ตั้งค่า/โยก, Staff เห็นโยกแต่ไม่เห็นทะเบียนลูกค้า/สินค้า/การเงิน/ตั้งค่า และไม่มีปุ่มรับล็อต/ส่งออก/Audit

**ขอบเขตการอ่านข้อมูล API:** Backend กรองข้อมูล Admin-only ใน `GET /api/customer-state` และ `GET /api/state`; Staff เห็นประวัติการโยกที่จำเป็นต่อการทำงาน แต่ไม่เห็นข้อมูลการเงิน/ตั้งค่าระบบ และ `GET /api/customers` จำกัดไว้ที่ Admin กับ Order taker. Snapshot หลักยังมีข้อมูลลูกค้าสำหรับสร้างออเดอร์ให้ทุก Role จึงไม่ควรถือว่าข้อมูลติดต่อลูกค้าถูกปกปิดจาก Staff

| การกระทำ | สิทธิ์ |
|---|---|
| สร้างบิลปกติ/ลูกหนี้/พรีออเดอร์, แก้ไขบิล, พิมพ์ใบส่งของ/สลิป QR | ทั้ง 3 Role |
| เปลี่ยนสถานะกำลังจัด → จัดเสร็จ → ส่งแล้ว | ทั้ง 3 Role |
| จัดสรรสต็อกให้พรีออเดอร์ที่ถึงคิว และเปิดเคลม | ทั้ง 3 Role |
| ยกเลิกบิล/พรีออเดอร์, รับชำระ AR, ถอนเคลม | Admin |
| รับล็อต, ปรับยอด/ตรวจนับ, รับคืนตะกร้าจากลูกค้า/รถสวน | Admin |
| จัดการสินค้า/ราคา, AP/AR, ตั้งค่า | Admin |
| โยกส้มจากบิลที่ส่งแล้วและเข้าเงื่อนไข | Admin และ Staff |
| ดูสต็อกและตะกร้าค้าง | ทั้ง 3 Role; Order taker/Staff ดูอย่างเดียว |

## 3. คู่มือทุกหน้า

### มอนิเตอร์โรงแพ็ค

- **จอทีวีโรงแพ็ค:** แสดงบิลแยก “กำลังจัด”, “จัดเสร็จ”, “ส่งแล้ว”; ปุ่มบนบิลเปลี่ยนสถานะไปขั้นถัดไป เปิด/ออกเต็มจอ เปิด/ปิดเสียงและทดลองเสียงได้ ป้ายด้านบนแจ้ง realtime, กำลังเชื่อมต่อ, Offline หรือ Local-only
- **สรุปยอดแพ็ค:** รวมกิโลกรัมส้มและจำนวนกล่องของออเดอร์วันนี้ แยกช่องทาง อ่านอย่างเดียว ข้อมูลคำนวณจากออเดอร์กลาง; ป้าย “ข้อมูลตัวอย่าง” เป็นข้อความในหน้าจอ ไม่ใช่หลักฐานยืนยันว่า/ไม่ว่าเชื่อม TiDB อยู่

### ออเดอร์และเคลม

- **รับออเดอร์:** ค้นหา/เลือกลูกค้า หรือเพิ่มลูกค้าใหม่, เลือกช่องทาง สินค้า/จำนวน ส่วนลด ค่าส่ง วันส่ง และตะกร้าที่ติดไป แล้วบันทึกเป็นเงินสด/เครดิต AR หรือพรีออเดอร์พร้อมมัดจำ เลือกสินค้าที่สต็อกเพียงพอ
- **ออเดอร์:** ค่าเริ่มต้นแสดงบิลวันส่งวันนี้; เลือก **ทุกวัน** เพื่อดูบิลย้อนหลัง วันนี้ และล่วงหน้าทั้งหมดในตารางเดียว หรือเลือกวัน/ช่วงวันที่ได้ เปลี่ยนสถานะ แก้ข้อมูลลูกค้า/ที่อยู่/วันส่ง/หมายเหตุ/สินค้า และพิมพ์ใบส่งสินค้า/สลิป QR (QR ในสลิปใช้อ้างอิงบิล ไม่ใช่ QR รับเงิน) Admin ยกเลิกหรือรับ AR ได้; Admin/Staff โยกส้มได้เมื่อบิลขายส่ง (กก.) หรือราดหน้า ส่งแล้ว และมีส้มเหลือ
- **พรีออเดอร์:** แยกบิลรอจัดสรรกับจัดสรรแล้ว เมื่อส้มพร้อมให้กดจัดสรรสต็อกเพื่อเข้าสู่คิวแพ็คตามปกติ Admin ยกเลิกบิลได้
- **โยกส้มระหว่างบิล:** Admin/Staff เลือกบิลต้นทางที่ส่งแล้วและมีส้มเหลือ ระบุจำนวนไม่เกินยอดคงเหลือ แล้วเลือกบิลปลายทางหรือสาขาร้านราดหน้า ระบบเก็บประวัติและอัปเดตยอดรับโอน/โอนออก
- **เคลมสินค้า:** เลือกบิล ระบุปัญหา เบอร์/จำนวน วิธีแก้ และหมายเหตุ วิธีที่มีใน UI คือส่งสินค้าเปลี่ยน, คืนเงิน, ลดหนี้; รายการเคลมรอดำเนินการมีทางเลือกตัดส้มเสียหรือปรับลดยอด AR ตามเงื่อนไข ถอนเคสได้เฉพาะ Admin
- **ประวัติบิล:** Admin ใช้ค้นบิลย้อนหลังตามวันที่/เดือน/ปี

### คลังและล็อตส้ม

- **ภาพรวมสต็อก:** ดูส้มแยกเบอร์ กล่อง จุดเตือน ตะกร้าค้างรวมและรายละเอียดตามลูกค้า/บิล Admin มีปุ่มลัดไปรับส้ม ตรวจนับ จัดการชนิดส้ม/กล่อง และรับตะกร้าคืนจากจุดที่เลือก
- **รับส้มเข้าคลัง:** Admin เลือกสวนเราเองหรือซื้อแผงนอก ใส่จำนวนส้มแยกเบอร์ ต้นทุน และตะกร้าติดรถ ระบบสร้างล็อตอายุ 10 วันและลำดับ FIFO; ซื้อแผงนอกเพิ่ม AP
- **ส่งออกและคืนตะกร้า:** Admin ตัดส้มออกนอกระบบตามเบอร์/กก./ปลายทาง/เหตุผล โดยตัดล็อตเก่าก่อนแบบ FIFO หรือบันทึกจำนวนตะกร้าที่คืนรถสวน
- **ตรวจนับสต็อก:** Admin เลือกส้ม/กล่อง ใส่ยอดจริง ดูผลต่างจำนวนและมูลค่า แล้วบันทึกเพื่อปรับยอดและเก็บ Audit

### สินค้าและราคา

- **แคตตาล็อกสินค้า:** ดูสินค้า รูปแบบ เบอร์ หน่วย สูตรใช้ส้ม/กล่อง และราคาตามช่องทาง
- **สร้างสินค้า:** Admin กำหนดชื่อ รูปแบบชั่งกิโล/กล่อง/คละเบอร์ น้ำหนักส้มต่อหน่วย เบอร์ส้ม กล่อง และราคาเริ่มต้น
- **ตั้งราคาขาย:** Admin เพิ่มช่องทางและแก้ราคาแยกสินค้า/ช่องทาง ราคาจะนำไปใช้ในหน้า POS

### บัญชีและยอดขาย

- **ลูกหนี้และเจ้าหนี้:** Admin ใช้แท็บ AR เลื่อนวันครบกำหนดหรือรับเงิน/ปิดบิล, แท็บ AP บันทึกจ่ายเจ้าหนี้, แท็บคืนเงินบันทึกการคืนให้ลูกค้าและดูประวัติ
- **วิเคราะห์ยอดขาย:** Admin เลือกเดือน ดูยอดรับเงินจริง ต้นทุน FIFO กำไรขั้นต้น และสัดส่วนช่องทาง/สาขาราดหน้า บิล AR ที่ยังไม่จ่ายไม่นับเป็นเงินรับแล้ว

### ลูกค้าและตั้งค่าระบบ

- **ทะเบียนลูกค้า:** Admin/Order taker ดูยอดซื้อสะสม จำนวนบิล ตะกร้าค้าง และประวัติราคา รวมถึงเพิ่ม/แก้ข้อมูลลูกค้าได้จาก UI; Admin ลบลูกค้าได้เมื่อไม่มีตะกร้าค้างหรือบิลที่กำลังจัด ส่วน Staff ไม่เห็นหน้านี้
- **ตั้งค่าระบบ:** Admin จัดการชื่อสวน สาขา ผู้รับผิดชอบ เบอร์ส้ม กล่อง ตะกร้า และข้อมูลระบบได้ มีช่องรหัสผ่านสำหรับ 3 Role แต่ปุ่มบันทึกของ UI เก็บค่าไว้ใน snapshot เก่า ไม่ได้เรียก API ผู้ใช้เพื่อเปลี่ยนรหัส Login จริง ห้ามใช้ช่องนี้เปลี่ยนรหัสบัญชีจริงจนกว่าจะเชื่อมกับ `/api/users`; API ผู้ใช้รองรับ Admin สร้าง/แก้/ปิดใช้งานบัญชี แต่ UI ปัจจุบันยังไม่มีฟอร์มนี้
- ส่วน **Realtime Sync URL** เป็นค่าตั้งค่าใน snapshot ไม่ได้เปลี่ยน endpoint WebSocket `/api/events` ที่ Backend ใช้อยู่

## 4. Flowchart งานและข้อมูล

### ทุกหน้าที่บันทึก

```text
ผู้ใช้ (Role) → หน้าเว็บจริงใน index.html → GET/PUT /api/customer-state { revision, data }
     → Backend ตรวจ session + Role + revision
     → TiDB Transaction ล็อก customer_app_state
        ├─ UPDATE customer_app_state.state_json และ revision
        ├─ แปลงข้อมูล UI เป็น ERP snapshot ใน farm_state
        ├─ ซิงค์ตาราง ERP ที่เกี่ยวข้อง
        └─ INSERT audit_logs
     → COMMIT → หน้าแจ้งผล → /api/events แจ้งเครื่องอื่น
```

หน้าเว็บปัจจุบันใช้ `customer_app_state` เป็น snapshot ต้นทาง; `farm_state` และตาราง ERP เป็นข้อมูลที่ Backend สร้าง/ซิงค์จาก snapshot นั้น การเขียน snapshot, projection และตาราง ERP ทำใน transaction เดียว และ `revision` ป้องกันการเขียนทับข้อมูลที่ใหม่กว่า `localStorage` เป็นข้อมูลใน Browser ไม่ใช่หลักฐานว่าบันทึกลง TiDB แล้ว

### บิลปกติและลูกหนี้

```text
รับออเดอร์ → เลือกสินค้า/ลูกค้า/ช่องทาง/ยอด
   → ตรวจและจองส้มล็อต FIFO + กล่อง → orders + order_items + stock_reservations
   → กำลังจัด → จัดเสร็จ → ส่งแล้ว
   → เงินสด: นับ Cash-Basis เมื่อรับเงินจริง
   → เครดิต AR: ยังไม่นับจน Admin รับชำระ
```

### พรีออเดอร์

```text
จอง + มัดจำ → orders(pre_order=1, allocated=0) → ยังไม่ตัดสต็อก
   → Admin รับล็อต → ผู้มีสิทธิ์กดจัดสรร → จองสต็อก → คิวแพ็ค → ส่ง
```

### คลังและการเงิน

```text
รับล็อต → stock_lots + receiving_records + orange_kg_stock/กล่อง/ตะกร้า
   ├─ ซื้อแผงนอก → payables(AP) → Admin บันทึกจ่าย
   └─ บิลขาย → orders/items → ลูกหนี้ค้าง → Admin รับเงินจริง → Cash-Basis

ส่งบิลแล้ว → เคลม → claims → เปลี่ยนสินค้า / คืนเงิน / ลด AR
ส่งบิลขายส่งหรือราดหน้าแล้ว → โยกส้ม → transfers + บิลปลายทาง
ตะกร้าส่ง/คืน → baskets + basket_movements
ตรวจนับ → audit_logs + ปรับ stock
```

## 5. Backend และการซิงค์

- Login: `POST /api/auth/login`; session: `GET /api/auth/session`; Logout: `POST /api/auth/logout`
- หน้าเว็บจริงโหลด/บันทึกผ่าน `GET/PUT /api/customer-state` และส่ง `revision` ที่โหลดล่าสุด; Backend project ไปยัง `farm_state` และตาราง ERP
- `GET/PUT /api/state` เป็น ERP snapshot endpoint อีกชุด ไม่ใช่ endpoint หลักที่หน้าเว็บ HTML ปัจจุบันใช้
- Order API: `GET/POST /api/orders`, `PATCH /api/orders/:id`, `POST /api/orders/:id/cancel`
- ลูกค้า: `GET/POST /api/customers`; สต็อก/รับล็อต: `GET/POST /api/inventory`
- โมดูลเพิ่มเติมอยู่ใต้ `/api`: `preorders`, `claims`, `transfers`, `receiving-records`, `outbound-records`, `basket-movements`, `products`, `payables`, `refunds`, `stock`, `finance`, `settings`, `harvest-forecasts`, `sales`, `audit`
- API ผู้ใช้ Admin-only: `GET/POST /api/users`, `PATCH/DELETE /api/users/:id`; `DELETE` ปิดบัญชี (`active=0`) ไม่ได้ลบแถว
- Real-time: WebSocket `/api/events` ต้องมี session ที่ใช้ได้; Health: `GET /api/health` ตรวจการเชื่อมต่อ DB ด้วย `SELECT 1`

API สำหรับอ่าน snapshot และสมุดลูกค้ากรองตาม Role ตามขอบเขตข้างต้น; การเขียนผ่าน API โมดูลยังตรวจสิทธิ์ตาม Role. การตั้งค่าบัญชีผู้ใช้ต้องทำผ่าน API ผู้ใช้ซึ่ง Admin-only และ snapshot จะไม่ส่งหรือเก็บรหัสผ่านใน `usersDatabase`

## 6. พจนานุกรมตาราง TiDB

สคริปต์ Migration สร้าง 26 ตารางจาก `backend/sql/schema.sql` และ `backend/sql/migrations/*.sql`; รวม `schema_migrations` อีก 1 ตาราง เป็น 27 ตาราง

| ตาราง | หน้าที่ / หน้าที่เกี่ยวข้อง |
|---|---|
| `users` | ชื่อผู้ใช้, role, active และ password hash; Login/ตั้งค่า |
| `sessions` | session id, user id, token hash, วันหมดอายุ; Login/Logout |
| `farm_state` | snapshot JSON หลัก, revision, ผู้แก้และเวลา; ทุกหน้าที่เปลี่ยนข้อมูล |
| `customer_app_state` | snapshot JSON ที่หน้าเว็บ HTML ใช้, revision และผู้แก้; Backend แปลงต่อไปเป็น `farm_state`/ตาราง ERP |
| `customers` | ลูกค้า ที่อยู่ ยอดซื้อสะสม เครดิตเคลม ตะกร้าค้าง; POS/ทะเบียนลูกค้า |
| `orders` | หัวบิล username ผู้สร้าง (`created_by_username`); หน้าเว็บแสดงชื่อ `display_name` ยอด วันส่ง สถานะจ่าย/แพ็ค AR/Preorder/Transfer |
| `order_items` | รายการสินค้า ราคา จำนวน และยอดบรรทัด |
| `stock_reservations` | สต็อกส้ม/กล่องที่จองกับเลขบิล |
| `products` | แคตตาล็อก สูตรตัดส้ม/กล่อง หน่วย ราคาและสถานะ |
| `channel_pricing` | ราคาสินค้าแยกช่องทาง |
| `stock_lots` | ล็อต วันรับ/หมดอายุ ต้นทุนและยอดเหลือ FIFO |
| `orange_kg_stock` | ส้มคงเหลือแยกเบอร์ |
| `box_stock` | กล่องคงเหลือแยกชนิด |
| `inventory_boxes` | จำนวนกล่องและต้นทุนต่อหน่วย |
| `basket_inventory` | จำนวน/จุดเตือน/ยอดใช้งานของประเภทตะกร้าในคลัง |
| `receiving_records` | ประวัติรับล็อต ปริมาณ ตะกร้า ต้นทุน และ AP |
| `outbound_records` | ประวัตินำส้มออกนอกระบบ/ปลายทาง/จำนวน |
| `baskets` | ยอดตะกร้าค้างรายลูกค้าหรือรถสวน |
| `basket_movements` | ประวัติส่งและรับคืนตะกร้า |
| `payables` | เจ้าหนี้ AP ผู้ขาย ยอด กำหนดจ่าย และสถานะ |
| `claims` | เคลม ปัญหา วิธีแก้ จำนวนเงิน สถานะ |
| `refund_history` | ประวัติคืนเงินจริงและบิลที่เกี่ยวข้อง |
| `transfers` | ประวัติโยกส้ม ต้นทาง ปลายทาง และปริมาณ |
| `harvest_forecasts` | รอบเก็บเกี่ยวคาดการณ์ วัน ปริมาณ แหล่ง และสถานะ |
| `audit_logs` | ใครทำอะไร กับข้อมูลประเภทไหนและเมื่อใด |
| `system_settings` | JSON ของข้อมูลหลัก จุดเตือน และช่องทางขาย |
| `schema_migrations` | รายชื่อ migration ที่ถูกใช้แล้ว (ระบบจัดการอัตโนมัติ) |

**ไม่มีตาราง AR แยก:** ยอดลูกหนี้และสถานะจ่ายอยู่ใน `orders`; เจ้าหนี้อยู่ `payables`  
**รายการสินค้าในบิล:** เก็บเป็น JSON ใน `orders.items` และมีแถวแยกใน `order_items`  
**ประวัติ:** `audit_logs`, `receiving_records`, `outbound_records`, `basket_movements`, `claims`, `transfers`, `refund_history` เป็นจุดดูประวัติตามชนิดเหตุการณ์

## 7. SQL สำหรับตรวจข้อมูล (อ่านอย่างเดียว)

ใน TiDB Cloud SQL Editor เลือกคลัสเตอร์และฐาน `orange_farm` ก่อน ใช้ SQL อ่านข้อมูลเท่านั้น ห้าม `UPDATE`, `DELETE`, `TRUNCATE`, `DROP` เพื่อทดสอบ และห้ามดึง password hash/session token ออกมา

### ตรวจการเชื่อมต่อ ตาราง และ Migration

```sql
SELECT 1 AS tidb_connection_ok;
SHOW TABLES;

SELECT version, applied_at
FROM schema_migrations
ORDER BY applied_at;
```

### ตรวจ snapshot ว่ามี revision ใหม่

```sql
SELECT state_id, revision, updated_by, updated_at
FROM farm_state
WHERE state_id = 'main';

SELECT state_id, revision, updated_by, updated_at
FROM customer_app_state
WHERE state_id = 'main';
```

หลีกเลี่ยงการ SELECT/export `state_json` ทั้งก้อน เพราะอาจมีค่าตั้งค่าเดิมที่อ่อนไหว

### ตรวจลูกค้าทดสอบและยอดสะสม

```sql
SELECT customer_id, name, phone, lifetime_orders, lifetime_sales,
       claim_credit_balance, outstanding_baskets, created_at, updated_at
FROM customers
WHERE name LIKE '%ทดสอบ TiDB%'
ORDER BY created_at DESC
LIMIT 20;
```

### ตรวจบิลล่าสุดและรายการสินค้า

```sql
SELECT order_id, created_by_username, customer_name, channel, total_amount, payment_method,
       payment_status, deposit, remaining_due, pre_order, allocated, status,
       created_at, updated_at
FROM orders
ORDER BY created_at DESC
LIMIT 20;
```

```sql
SELECT o.order_id, o.customer_name, oi.item_index, oi.name, oi.quantity,
       oi.unit, oi.unit_price, oi.line_total
FROM orders AS o
JOIN order_items AS oi ON oi.order_id = o.order_id
ORDER BY o.created_at DESC, oi.item_index
LIMIT 50;
```

เปลี่ยนเงื่อนไขเป็น `WHERE o.order_id = 'เลขบิลจากหน้าเว็บ'` เพื่อดูบิลหนึ่งใบ

### ตรวจการจองสต็อกและยอดล็อต

```sql
SELECT order_id, allocation_type, lot_id, grade, box_type, quantity, status
FROM stock_reservations
WHERE order_id = 'เลขบิลจากหน้าเว็บ';

SELECT lot_id, source, received_at, expires_at, received_kg, remaining_kg,
       remaining_kg_by_grade
FROM stock_lots
ORDER BY received_at DESC
LIMIT 20;

SELECT grade, quantity_kg, updated_at
FROM orange_kg_stock
ORDER BY grade;
```

### ตรวจรับล็อต/AP/เคลม/โยก/ตะกร้า/Audit

```sql
SELECT receiving_id, lot_id, source, received_at, received_kg,
       basket_count, cost_amount, payable_id
FROM receiving_records ORDER BY created_at DESC LIMIT 20;

SELECT payable_id, payable_type, supplier, amount, payable_date, due_date, paid, paid_at
FROM payables ORDER BY created_at DESC LIMIT 20;

SELECT claim_id, order_id, customer_name, action, amount, status,
       resolution, resolution_amount, claim_date
FROM claims ORDER BY created_at DESC LIMIT 20;

SELECT transfer_id, source_order_id, destination_order_id, destination,
       orange_kg, transfer_date
FROM transfers ORDER BY created_at DESC LIMIT 20;

SELECT basket_id, customer_id, customer_name, quantity_outstanding, last_movement
FROM baskets ORDER BY customer_name;

SELECT audit_id, actor_user_id, action, entity_type, entity_id, created_at
FROM audit_logs ORDER BY created_at DESC LIMIT 50;
```

## 8. ขั้นตอนทดสอบว่าบิลลง TiDB จริง

ทำเฉพาะเมื่อได้รับอนุญาตให้สร้างข้อมูลทดสอบในฐานจริง บิลปกติจะเปลี่ยนสต็อกจริง

1. ตรวจ Health ทั้ง URL Render และ Vercel ให้ตอบ 200
2. Login เป็น `order_taker` หรือ Admin เพิ่มลูกค้าทดสอบ เช่น `ทดสอบ TiDB 20261201` และใช้เบอร์โทรไม่ซ้ำ
3. ก่อนออกบิล รัน SQL ตรวจ revision ใน `customer_app_state`, `farm_state` และยอดลูกค้าไว้
4. เข้า **รับออเดอร์** เลือกลูกค้าทดสอบ เลือกสินค้าที่มีสต็อกและจำนวนต่ำ ๆ เลือกบิลปกติเงินสด แล้วบันทึก
5. รอข้อความกำลังบันทึกหาย ตรวจไม่มี sync error แล้วจดเลขบิลจากหน้าออเดอร์รายวัน
6. รีเฟรชหน้า ยืนยันว่าบิลยังอยู่
7. รัน SELECT ด้านบน: ควรพบลูกค้าใน `customers`, บิลใน `orders`, สินค้าใน `order_items`, revision ใหม่ใน `customer_app_state` และ `farm_state`; ถ้าใช้ส้ม/กล่องตรวจ `stock_reservations` และยอดคงเหลือ

Order taker เพิ่ม/แก้ลูกค้าและออกบิลได้; Staff ออกบิลได้แต่ไม่มีหน้า “ทะเบียนลูกค้า”; Admin ทำได้ทุกขั้นตอน หากข้อมูลไม่ขึ้นหรือมี sync error อย่าออกบิลซ้ำจนตรวจสอบเลขบิล/DB เสร็จ

ผลทดสอบ API จริงเมื่อ 1 ธันวาคม 2026 ใช้เฉพาะ record `QA-TIDB-CRUD-*` ที่ยอดเงิน/สต็อกเป็นศูนย์ ตรวจพบ record ใน TiDB ก่อน cleanup และนำออกเฉพาะ record QA ที่ถอดออกได้หลังตรวจแล้ว ผู้ใช้ QA ที่สร้างผ่าน `/api/users` ถูกปิดใช้งานและคงแถวไว้ตามพฤติกรรมระบบ ส่วน `audit_logs` และ revision ถูกเก็บไว้ ไม่มีการรับเงินจริงหรือโยกสต็อกจริง

## 9. ขอบเขต UI ปัจจุบันและข้อควรระวัง

- หน้าพรีออเดอร์แสดงคิวรอ/จัดสรรและยกเลิก; ปุ่มจัดการแผนรอบส้มเข้าล่วงหน้าถูกปิดไว้ใน UI ปัจจุบัน จึงจัดการ `harvest_forecasts` ได้ผ่าน Admin API เท่านั้น
- UI เคลมปัจจุบันให้เปิดเคสด้วยวิธีส่งสินค้าเปลี่ยน/คืนเงิน/ลดหนี้; ตอนปิดเคส UI มีทางเลือกตัดส้มเสียหรือปรับลดยอด AR **ยังไม่มีตัวเลือกเพิ่มเครดิตเคลมเข้ายอดลูกค้า และการคืนเงินจากเคลมไม่ได้มีขั้นตอนบันทึกจ่ายในหน้านี้** แท็บคืนเงินในบัญชีใช้กับบิลที่ยกเลิก
- ช่องรหัสผ่านใน Settings บันทึกในข้อมูล UI เก่า ไม่ได้แก้บัญชีในตาราง `users`; ใช้ Admin API `/api/users` สำหรับบัญชีจริง และทดสอบการเปลี่ยนรหัสใน staging เท่านั้น
- `GET /api/customer-state`, `GET /api/state` และ `GET /api/customers` ตอบข้อมูลให้ทุก Role ที่ Login ได้; UI ที่ซ่อนหน้าไม่ได้ป้องกันการอ่านข้อมูลผ่าน API ปัจจุบันยังไม่มีการกรอง snapshot ตาม Role
- อย่า SELECT/export ค่า `state_json` ทั้งก้อนจาก `customer_app_state` ไปยังเอกสารหรือแชต เพราะอาจมีค่าตั้งค่าเก่าที่มีความอ่อนไหว
- การแก้ไขฐานข้อมูลด้วย SQL โดยตรงอาจทำให้ `farm_state` กับตารางรายงานไม่ตรงกัน ให้ใช้หน้าเว็บ/API ที่มีสิทธิ์แทน

## 10. แก้ปัญหา

| อาการ | จุดตรวจ |
|---|---|
| Login timeout | Render ต้อง Live; Health ต้อง 200; ตรวจ Deploy Logs และ environment ของ TiDB |
| Login ผ่านแต่โหลดข้อมูลไม่ได้ | ตรวจ migration/seed และ `customer_app_state` กับ `farm_state` มี `state_id='main'` |
| บันทึกแล้วขึ้น sync error | อ่านข้อความ error; ตรวจ role, revision, เบอร์ซ้ำ, stock พอ และ Backend logs |
| บิลหายหลังรีเฟรช | ตรวจ `farm_state`, `orders`, `order_items` และสถานะ sync; localStorage ไม่ใช่หลักฐานว่าบันทึกสำเร็จ |
| จอ TV ไม่ realtime | ต้องมี session, health ผ่าน และ WebSocket `/api/events` เชื่อมได้ |
| แก้ AR ที่จ่ายแล้วไม่ได้ | ระบบล็อกยอด/ประเภทบิลเครดิตที่ชำระแล้วโดยตั้งใจ |
| เข้า URL/เมนูไม่ได้ | ตรวจ Role; หน้าอาจถูกจำกัดสิทธิ์ตามตาราง |

## 11. ไฟล์อ้างอิงในโครงการ

- หน้าเว็บที่ Deploy, เมนูและ Role: `index.html`
- โหลด/บันทึก snapshot และสิทธิ์: `backend/src/routes/customerStateRoutes.js`
- API และ Role guards: `backend/src/server.js`, `backend/src/routes/`
- Schema/Migration: `backend/sql/schema.sql`, `backend/sql/migrations/`
- Projection/transaction และ normalized-table sync: `backend/src/services/customerAppStateProjection.js`, `backend/src/controllers/farmStateController.js`, `backend/src/db/farmStateRepository.js`
- จัดการบัญชี Login จริง: `backend/src/routes/usersRoutes.js`, `backend/src/controllers/usersController.js`
- ER Diagram เชิงเทคนิค: `DATABASE_FLOWCHART.md`
