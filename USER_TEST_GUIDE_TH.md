# คู่มือทดสอบระบบสวนส้มและตรวจสอบข้อมูล TiDB

**Test plan ภาษาไทยสำหรับ Admin, Order taker, Staff และผู้ดูแลฐานข้อมูล**  
ปรับปรุงตามหน้าเว็บ, Backend และการตรวจระบบ ณ 3 ธันวาคม 2026

> **ข้อสำคัญ:** คู่มือนี้เป็นขั้นตอนทดสอบ ไม่ได้หมายความว่าได้ทำรายการกับฐานข้อมูลจริงแล้ว ให้ทดลองสร้าง/แก้/ยกเลิกข้อมูลในระบบทดสอบหรือฐานข้อมูลสำรองก่อนเท่านั้น อย่าทดลอง `INSERT`, `UPDATE` หรือ `DELETE` กับ production โดยตรง

## สารบัญ

1. ขอบเขตและกติกาความปลอดภัย
2. เตรียมฐานข้อมูลทดสอบ
3. ชุดทดสอบอัตโนมัติและความหมายของผล
4. ทดสอบจากหน้าเว็บครบทุกระบบ
5. ตาราง CRUD ของข้อมูลทั้ง 27 ตาราง
6. SQL ตรวจสอบข้อมูลทุกตาราง (อ่านอย่างเดียว)
7. ตัวอย่าง SQL เพิ่ม/แก้/ลบแบบย้อนกลับได้
8. เกณฑ์ผ่านและทำความสะอาดข้อมูลทดสอบ

## 1. ขอบเขตและกติกาความปลอดภัย

### แยกการทดสอบออกจากระบบจริง

- แนะนำให้ใช้ Vercel Preview + Render Staging + TiDB ฐานทดสอบแยก หรือใช้ฐาน local ทดสอบที่ไม่มีข้อมูลจริง
- สำหรับการตั้งค่าที่ใช้กับคู่มือนี้ เว็บ Vercel ส่ง `/api/*` ไป Render และผู้ดูแลยืนยันว่า Render ใช้ฐาน Staging แยก; ตรวจชื่อฐานด้วย `SELECT DATABASE()` ก่อนเริ่มเสมอ
- ตรวจ `TIDB_DATABASE` ก่อนสั่ง migration/seed ห้ามใช้ชื่อฐาน production สำหรับการทดสอบล้างข้อมูล
- ใช้ชื่อและเบอร์โทรทดสอบที่ไม่ใช่ข้อมูลลูกค้าจริง เช่น `QA-ORD-<วันที่>` และเบอร์สำรองที่ไม่ซ้ำ
- ก่อน/หลังแต่ละชุด ทดสอบ health, revision, จำนวนแถว และบันทึกเลขรายการไว้ อย่าคาดเดาจากข้อความ “บันทึกสำเร็จ” อย่างเดียว
- production ให้ใช้ SQL แบบ `SELECT` เท่านั้น การยกเลิกบิลหรือถอนเคสจากหน้าเว็บก็สร้างประวัติ/ผลกระทบจริง จึงควรทำเฉพาะเมื่อผู้ดูแลอนุมัติ

### เหตุผลที่ห้ามแก้ตาราง ERP ตรง ๆ

หน้าเว็บจริงใช้ `customer_app_state` เป็น snapshot ต้นทาง เมื่อเว็บบันทึก `PUT /api/customer-state` Backend ใช้ transaction และ revision lock แล้วแปลง snapshot ไปยัง `farm_state` และซิงค์ตาราง ERP ที่เกี่ยวข้อง การแก้เฉพาะตาราง projection ด้วย SQL อาจทำให้หน้าเว็บ รายงาน และ snapshot ไม่ตรงกัน ส่วน `PUT /api/state` เป็น ERP snapshot endpoint อีกชุด ไม่ใช่เส้นทางหลักของหน้าเว็บ HTML

ใช้หน้าเว็บ/API ที่มีสิทธิ์เพื่อสร้างหรือแก้ข้อมูลในระบบจริง ส่วน SQL ใช้ตรวจสอบเท่านั้น หากจำเป็นต้องทดสอบ DML ให้ทำในฐานทดสอบเฉพาะ และใช้ transaction ที่จบด้วย `ROLLBACK` ตามตัวอย่างในหัวข้อ 7

## 2. เตรียมฐานข้อมูลทดสอบ

### 2.1 ตรวจบริการ

1. เปิด `https://bell-orange-farm-frontend.onrender.com/api/health`
2. เปิด `https://bell-orange-farm-frontend.vercel.app/api/health`
3. ทั้งสอง URL ต้องได้ HTTP 200 และ JSON มี `status: "ok"`; ถ้าไม่ผ่านให้หยุดก่อน ไม่ทดสอบเขียนข้อมูล
4. ใน Render ตรวจ service เป็น Live และ Logs ไม่มี error เชื่อมต่อ TiDB

### 2.2 ตรวจฐานข้อมูลก่อนทดสอบ

เลือกฐานข้อมูลทดสอบที่ถูกต้องใน TiDB Cloud SQL Editor แล้วรัน:

```sql
SELECT DATABASE() AS selected_database;
SELECT 1 AS tidb_connection_ok;

SELECT state_id, revision, updated_at
FROM farm_state
WHERE state_id = 'main';

SELECT state_id, revision, updated_at
FROM customer_app_state
WHERE state_id = 'main';

SELECT version, applied_at
FROM schema_migrations
ORDER BY applied_at;
```

ต้องเลือกฐานที่ตั้งใจทดสอบและมี `farm_state.state_id = 'main'` หากไม่มี ให้ผู้ดูแลเตรียมฐานด้วย migration/seed บนฐานทดสอบก่อน อย่ารัน seed ซ้ำโดยไม่ตรวจฐาน เพราะ seed สร้างบัญชี/ข้อมูลตั้งต้นตาม Environment

### 2.3 บันทึก baseline

ก่อนแต่ละ flow จดค่า `revision`, จำนวนแถวที่เกี่ยวข้อง และยอด stock ไว้ เพื่อเทียบหลังทำ:

```sql
SELECT revision, updated_at
FROM farm_state
WHERE state_id = 'main';

SELECT revision, updated_at
FROM customer_app_state
WHERE state_id = 'main';

SELECT COUNT(*) AS orders_count FROM orders;
SELECT COUNT(*) AS customers_count FROM customers;
SELECT COUNT(*) AS lots_count FROM stock_lots;
SELECT grade, quantity_kg FROM orange_kg_stock ORDER BY grade;
SELECT box_type, quantity FROM box_stock ORDER BY box_type;
```

บันทึก revision ของทั้ง `customer_app_state` และ `farm_state`; ควรเพิ่มเมื่อมีการบันทึก state สำเร็จ การจัดการผู้ใช้ผ่าน API ใช้ transaction ของตนเอง

### Flow การทดสอบ

```text
เลือกฐานทดสอบ → Health 200 → จด revision/ยอดก่อน
       → Login ด้วย Role ที่ต้องทดสอบ
       → เพิ่มข้อมูล → แก้ข้อมูล → ทดลองยกเลิก/ลบเฉพาะที่ UI รองรับ
       → รอ Sync สำเร็จ → Refresh หน้า
       → SELECT ตารางที่เกี่ยวข้อง → เทียบยอด/สถานะ/Revision
       → Restore snapshot หรือ cleanup บนฐานทดสอบ
```

## 3. ชุดทดสอบอัตโนมัติและความหมายของผล

รันใน PowerShell ที่ root ของ repository:

```powershell
npm run lint
npm run build
npm run test:e2e
node --test
npm --prefix backend test
```

- `lint` ตรวจรูปแบบและกฎโค้ด; `build` ตรวจ production bundle
- Frontend unit tests และ Backend tests ใช้ Node test runner
- Playwright E2E ปรับให้ทดสอบหน้าเว็บ HTML จริงที่ `index.html`; ผลล่าสุดผ่านครบ 12 tests: session timeout/login, รหัสผ่านผิด/Logout, Admin เปิดครบ 19 views, Order taker เพิ่มลูกค้าและส่ง snapshot, Staff/Order taker ถูกจำกัดหน้าใน UI, ตัวกรองทุกวัน, ไม่มีฟังก์ชันวางแชท, บอร์ดข้อมูลหนาแน่น และเปลี่ยนรหัสผ่านจาก Settings โดยตรวจ API request และไม่เก็บรหัสผ่านใน localStorage
- **E2E ใช้ mock `/api/auth/*` และ `/api/customer-state` ในหน่วยความจำ** ไม่ได้เขียนลง Render หรือ TiDB จริง; ยืนยัน flow บนหน้าเว็บและ request shape เท่านั้น ไม่ใช่หลักฐาน production persistence
- การยืนยัน TiDB จริงต้องทำ manual smoke test ในหัวข้อ 4.1 แล้วตรวจ SQL ในหัวข้อ 6

หากคำสั่งใดไม่ผ่าน ให้เก็บ error เต็มและชื่อ test ที่ล้มเหลว ห้ามแก้ environment production เพื่อทำให้ test ผ่าน

## 4. ทดสอบจากหน้าเว็บครบทุกระบบ

### 4.0 ขอบเขตหน้าเว็บและ Role ที่ต้องทดสอบ

ระบบมี 19 หน้า; ตารางนี้เป็น checklist ทีละหน้า ส่วน Role ให้ทดสอบตามสิทธิ์ที่ระบุ ไม่ต้องพยายามเปิดหน้าที่ role นั้นไม่มีสิทธิ์

| หน้า | Role ที่เข้าได้ | ขั้นตอนทดสอบหลัก / ผลที่คาด |
|---|---|---|
| จอทีวีโรงแพ็ค | ทั้ง 3 | แสดงคิว; เปลี่ยนสถานะงาน; เปิดอีก browser แล้วตรวจ realtime/refresh |
| สรุปยอดแพ็ค | ทั้ง 3 | ตรวจยอดส้ม/กล่องรวมตามออเดอร์ในวันและช่องทาง |
| รับออเดอร์ | ทั้ง 3 | เพิ่มลูกค้า (Admin/Order taker), บิลเงินสด/เครดิต/จอง, ตรวจ validation และสต็อก |
| ออเดอร์รายวัน | ทั้ง 3 | ค้น/กรอง, แก้บิล, เปลี่ยนสถานะ, พิมพ์; Admin ยกเลิก/รับ AR; Admin/Staff โยก |
| พรีออเดอร์ | ทั้ง 3 | สร้างมัดจำ → ก่อนจัดสรรไม่ตัดสต็อก → จัดสรรแล้วเข้าคิว; Admin ยกเลิก |
| โยกส้มระหว่างบิล | Admin/Staff | โยกจากบิลที่ส่งแล้วและมียอดเหลือ; สร้างปลายทาง/ประวัติ; จำนวนเกินต้องถูกปฏิเสธ |
| เคลมสินค้า | ทั้ง 3 | เปิดเคสจากบิลที่ส่งแล้ว, บันทึกวิธีแก้; Admin ถอนเคสที่ยังไม่ทำ |
| ประวัติบิล | Admin | ค้นด้วยวัน/เดือน/ปี; ตรวจบิลที่จัดเสร็จ/ส่งแล้ว |
| ภาพรวมสต็อก | ทั้ง 3 | ดูยอดส้ม/กล่อง/ตะกร้าค้าง; Admin ใช้ปุ่มรับคืนจากจุดที่เลือก |
| รับส้มเข้าคลัง | Admin | รับล็อตสวนเองและล็อตแผงนอกใน staging; ตรวจ FIFO/AP/ตะกร้า |
| ส่งออกและคืนตะกร้า | Admin | ส่งส้มออกแล้วตรวจ stock ลด; ทดสอบส่งตะกร้าคืนรถสวน |
| ตรวจนับสต็อก | Admin | บันทึกยอดจริงมากกว่า/น้อยกว่ายอดระบบ ตรวจ adjustment/Audit |
| แคตตาล็อกสินค้า | Admin | เปิดดูสินค้าทดสอบ สูตร เบอร์ กล่อง และราคาช่องทาง |
| สร้างสินค้า | Admin | สร้างสินค้า QA ด้วยรูปแบบและสูตรตัดสต็อกที่เลือก |
| ตั้งราคาขาย | Admin | เพิ่มช่องทางและแก้ราคาสินค้า ตรวจราคาที่ POS ใช้ |
| ลูกหนี้และเจ้าหนี้ | Admin | เลื่อน/รับ AR, จ่าย AP, คืนเงินบิลยกเลิก |
| วิเคราะห์ยอดขาย | Admin | เลือกเดือน ตรวจ Cash-Basis, ต้นทุน FIFO และกำไร |
| ทะเบียนลูกค้า | Admin/Order taker | ค้นหา, ดู, เพิ่ม/แก้ลูกค้า; Admin ลบได้ตามข้อจำกัด |
| ตั้งค่าระบบ | Admin | แก้ master data และเปลี่ยนรหัสผ่านบัญชี Role ผ่าน `/api/users`; เว้นช่องรหัสผ่านเพื่อไม่เปลี่ยน |

### ทดสอบการทำงานแยกตาม Role

| Role | ทำรายการที่ต้องลอง | ต้องถูกปฏิเสธ/ไม่แสดง |
|---|---|---|
| Admin | เข้า 19 หน้า; สร้าง/แก้บิล, รับล็อต, Audit, AP/AR, สร้างสินค้า/ราคา, เรียกจัดการผู้ใช้ผ่าน API, ยกเลิกบิล, ถอนเคลม | ปิดใช้งานบัญชี Admin ที่กำลัง Login อยู่ |
| Order taker | เพิ่ม/แก้ลูกค้าจาก POS, สร้าง/แก้บิลเงินสด-เครดิต-จอง, เปลี่ยนสถานะ, เปิดเคลม, ค้นทะเบียนลูกค้า | โยกส้ม, ยกเลิกบิล, รับ AR, แก้/คืน stock, หน้า Admin |
| Staff | สร้าง/แก้บิล, เปลี่ยนสถานะบนจอ TV/ออเดอร์, จอง/จัดสรร, เปิดเคลม, โยกส้ม, ดู stock | ทะเบียนลูกค้า, รับส้ม/ส่งออก/Audit, ตั้งค่าสินค้า/ราคา, AP/AR, Settings |

ผล E2E หน้าเว็บ HTML ล่าสุดผ่าน 12/12 tests; mock API สำหรับยืนยันการแก้รหัสผ่านจาก Settings และการออกจากระบบเมื่อเปลี่ยนรหัส Admin. การอ่าน snapshot ถูกกรองตาม Role และ `GET /api/customers` จำกัด Admin/Order taker; ทดสอบ API/TiDB บน staging แยกแล้ว แต่ E2E ใช้ mock จึงไม่ใช่หลักฐาน CRUD ผ่านหน้าเว็บกับ Production

### 4.1 Smoke test: เพิ่มลูกค้าและออกบิลเงินสด

เริ่มด้วย `order_taker` หรือ Admin ในฐานทดสอบ เพราะ role นี้สร้างลูกค้าใหม่และออกบิลได้

1. Login แล้วเข้า **รับออเดอร์** กด `+ ลูกค้าใหม่`; เพิ่มชื่อ `QA-TIDB-<วันที่>` เบอร์โทรทดสอบไม่ซ้ำ และที่อยู่ทดสอบ กด `บันทึกลูกค้าใหม่`
2. ก่อนสร้างบิล จด `customers.lifetime_orders`, `customers.lifetime_sales` และ revision ของ `customer_app_state` กับ `farm_state`
3. เลือกลูกค้านี้ เลือกช่องทางและสินค้าจำนวนน้อยที่มีสต็อก เลือกบิลปกติ/เงินสด และบันทึก เลือกจำนวนตะกร้าเป็น 0 เพื่อไม่สร้างหนี้ตะกร้า
4. รอข้อความ “กำลังบันทึกข้อมูลลงฐานข้อมูล...” หายไป ต้องไม่มี sync error จดเลขบิลจากข้อความสำเร็จหรือหน้าออเดอร์
5. Refresh หน้า แล้วค้นเลขบิล ต้องยังแสดงอยู่
6. ใช้ SQL ตรวจ `customers`, `orders`, `order_items`, `stock_reservations`, `stock_lots`, `orange_kg_stock`, `customer_app_state`, `farm_state` และ `audit_logs`
7. ยอดลูกค้าควรเพิ่มตามบิล และส้ม/กล่องคงเหลือลดตามสูตรสินค้า/การจอง

**หมายเหตุ:** ใช้บิลปกติเงินสดสำหรับรอบแรก พรีออเดอร์ที่ยังไม่จัดสรรจะไม่ตัดสต็อกและไม่มี reservation การสร้างลูกค้าไว้เฉย ๆ จะไม่เพิ่มยอด lifetime

### 4.2 สร้าง / แก้ / ยกเลิกบิลและตรวจคืนสต็อก

ใช้ข้อมูลทดสอบในฐานทดสอบเท่านั้น

1. สร้างบิลเงินสดที่ยังไม่ส่ง แล้วตรวจ `orders`, `order_items`, `stock_reservations`
2. เข้า **ออเดอร์รายวัน** กด **แก้ไขบิล** เปลี่ยนจำนวนสินค้า/วันส่ง/หมายเหตุ และบันทึก
3. ตรวจรายการและยอดใหม่ใน `orders` กับ `order_items`; ยอดสต็อกต้องถูกคำนวณใหม่ตรงกับ reservation
4. ทดสอบเปลี่ยนสถานะ `กำลังจัด → จัดเสร็จ → จัดส่งแล้ว`; ห้ามข้ามขั้น
5. สร้างอีกหนึ่งบิลที่ยังไม่ส่ง แล้วให้ Admin กด **ยกเลิกบิล** ระบบต้องคืนสต็อก เปลี่ยนสถานะเป็น `cancelled` และไม่ลบ record จริง
6. บิลที่ยกเลิกหลังรับเงินจะมีรายการรอคืนเงิน ให้ทดสอบแท็บ **คืนเงิน** เฉพาะ staging แล้วตรวจ `refund_history`
7. บิลที่ส่งแล้วหรือรายการโยกยกเลิกไม่ได้ เป็นข้อจำกัดที่ต้องผ่าน ไม่ใช่ test fail

### 4.3 พรีออเดอร์และ AR

1. สร้างพรีออเดอร์พร้อมมัดจำ เลือกจำนวนสินค้าที่ต้องการ
2. ก่อนจัดสรร ตรวจ `orders.pre_order=1`, `allocated=0` และไม่มีแถวจองส้ม/กล่องของบิลนี้ใน `stock_reservations`
3. ผู้ดูแลรับส้มเข้าล็อต จากนั้นเข้า **พรีออเดอร์** หรือ **ออเดอร์รายวัน** กดจัดสรร
4. ตรวจ `allocated=1`, มี reservation, stock ลด และบิลเข้า TV/คิวแพ็ค
5. สร้างบิลเครดิตปกติ ตรวจแท็บ AR แล้ว Admin เลื่อนวันครบกำหนด จากนั้นทดสอบ **รับเงิน / ปิดบิล**
6. ตรวจ `orders.payment_status`, `remaining_due`, `due_date`; รายงานยอดขายต้องนับเมื่อรับเงินจริง ไม่ใช่ตอนออกบิลเครดิต

### 4.4 คลัง FIFO, ล็อต, Audit และตะกร้า

1. **รับส้มเข้าคลัง:** Admin รับล็อตทดสอบจำนวนน้อย แหล่ง “สวนเราเอง” ต้นทุนถูกต้อง และตะกร้า 0; ตรวจ `stock_lots`, `receiving_records`, `orange_kg_stock`
2. ทดสอบแหล่ง “แผงนอก” เฉพาะ staging; ระบุต้นทุนทุกเบอร์ แล้วตรวจเกิด `payables` แบบยังไม่จ่าย
3. **ส่งออก:** ส่งส้มนอกระบบจำนวนน้อยจากล็อตทดสอบ ตรวจ `outbound_records` และยอดล็อต/สต็อกลดตาม FIFO
4. **ตรวจนับ:** บันทึกยอดจริงมากกว่ายอดระบบเล็กน้อย แล้วตรวจเกิด adjustment lot และรายการ Audit; ทดสอบยอดจริงน้อยกว่ายอดระบบด้วย หากมีสต็อกพอ
5. **ตะกร้า:** สร้างบิลทดสอบที่มีตะกร้าติดไป ตรวจ `baskets`, `basket_movements` และ `customers.outstanding_baskets`; Admin คืนตะกร้าจำนวนหนึ่ง ตรวจยอดลดและ movement ใหม่
6. เปลี่ยนระดับส้ม/กล่องในหน้า Settings ได้เฉพาะเมื่อไม่มีสินค้าและยอดสต็อกผูกอยู่ ระบบต้องปฏิเสธการลบรายการที่ยังถูกใช้งาน
7. ประวัติรับเข้า/ส่งออก/Audit เป็นบันทึกตรวจสอบ ไม่มีปุ่มลบ/แก้ record โดยตรง ให้ใช้การปรับยอดใหม่พร้อม Audit แทน

### 4.5 สินค้า ราคา ช่องทาง และลูกค้า

1. Admin สร้างสินค้าทดสอบที่ชื่อขึ้นต้น `QA-`; ตั้งเบอร์/รูปแบบ/กล่อง/น้ำหนักและราคาเริ่มต้น
2. ใน **ตั้งราคาขาย** แก้ราคาของสินค้าทดสอบหนึ่งช่องทาง แล้วเพิ่มช่องทาง `QA-ช่องทาง`
3. ตรวจ `products`, `channel_pricing`, `system_settings.salesChannels`; สินค้าต้องแสดงราคาใหม่ใน POS
4. สร้างบิลด้วยราคาทดสอบ ตรวจยอด `order_items`/`orders` ตามช่องทาง
5. แก้ราคาได้; UI ปัจจุบันไม่มีปุ่มลบสินค้า/ลบช่องทาง ให้เก็บเฉพาะ staging หรือคืนฐานทดสอบจาก snapshot
6. ทะเบียนลูกค้า Admin/Order taker เพิ่มและแก้ข้อมูลได้; Admin ลบได้เมื่อไม่มีตะกร้าค้างหรือบิลที่กำลังจัด

### 4.6 เคลม โยกส้ม และบัญชี

1. สร้างและส่งบิลกิโลกรัมทดสอบเพื่อให้เข้าเงื่อนไขเคลม/โยก
2. **เคลม:** เปิดเคสจากบิลที่ส่งแล้ว เลือกวิธีและบันทึก ตรวจ `claims`; ทดลองปิดเคสด้วยวิธีที่ UI เปิดให้
3. สร้างเคสใหม่สถานะยังไม่ดำเนินการ แล้ว Admin ถอนเคส ตรวจว่าแถวเคลมถูกนำออกจาก snapshot/tables; ไม่มีการ hard-delete ประวัติใน production
4. **โยก:** Admin/Staff เลือกบิลส่งแล้วที่มีกิโลกรัมเหลือ โยกจำนวนไม่เกินยอดคงเหลือไปปลายทางทดสอบ ตรวจ `transfers`, บิลต้นทาง/ปลายทางและยอดรับ/โอน
5. **AP:** จากล็อตแผงนอก บันทึกจ่ายในแท็บ AP ตรวจ `payables.paid=1` และ `paid_at`
6. **คืนเงิน:** ยกเลิกบิลที่ชำระแล้วใน staging จากนั้นบันทึกคืนเงินใน Finance ตรวจ `orders.refund_status` และ `refund_history`
7. **วิเคราะห์ยอดขาย:** เลือกเดือนที่มีรายการ ตรวจเงินสด/AR ที่รับแล้ว ต้นทุน และกำไรให้สอดคล้องกับรายการจริง

ข้อจำกัด UI ปัจจุบัน: คืนเงินจากเคลมไม่ได้บันทึกจ่ายผ่านหน้า Claims; แท็บคืนเงิน Finance ใช้บิลที่ยกเลิก, ไม่มีตัวเลือกเพิ่มเครดิตเคลมให้ลูกค้า และหน้า PreOrder ยังไม่มี UI จัดการ `harvest_forecasts`

### 4.7 ทดสอบมอนิเตอร์และการจำกัด Role

- เปิดหน้าจอ TV ในอีก browser context แล้วเปลี่ยนสถานะบิลจากอีกหน้าต่าง หน้าจอควรอัปเดตเมื่อ WebSocket เชื่อมต่อ; หลัง refresh ข้อมูลต้องโหลดจาก API อีกครั้ง
- ทดสอบสรุปแพ็คและประวัติบิลด้วยข้อมูลชุดเดียวกัน และค้นหาบิลตามวันที่
- Login `order_taker`: หน้า POS/ออเดอร์/ลูกค้าแสดงได้; เมนู Finance/คลังรับเข้า/ตั้งค่าถูกซ่อน
- Login `staff`: จอ TV/ออเดอร์/โยก/สต็อกแสดงได้; เมนู Customer registry/Settings/Admin inventory ถูกซ่อน
- โค้ดปัจจุบันกรอง `GET /api/customer-state` และ `GET /api/state` ตาม Role; `GET /api/customers` จำกัด Admin/Order taker. ต้องทดสอบซ้ำบน Backend ที่ Deploy ก่อนรับรองผล Production
- Login Admin: เข้าหน้าจัดการทั้ง 19 หน้าได้
- Logout แล้วตรวจ cookie session ใช้ซ้ำไม่ได้; password hash/token ห้ามแสดงในผล SQL/log ที่แชร์

### 4.8 บัญชีผู้ใช้และการตั้งค่าระบบ

- ใช้ Admin API `/api/users` สร้างผู้ใช้ QA ใน staging แล้วทดสอบ Login ตาม Role; ขั้นต่ำ API คือ 6 ตัวอักษร (กำหนดรหัสผ่านที่ยาวและไม่ใช้ซ้ำ)
- ช่องรหัสผ่านในหน้า Settings เปลี่ยนรหัสบัญชี Admin/Order taker/Staff ที่มีอยู่ผ่าน `PATCH /api/users/:id`; เว้นช่องไว้เพื่อไม่เปลี่ยน และรหัสใหม่ต้องยาวอย่างน้อย 6 ตัวอักษร
- การเปลี่ยนรหัสบัญชี Admin ที่กำลังใช้งานจะยกเลิก session และพากลับหน้า Login; ทดสอบเข้าสู่ระบบใหม่ด้วยรหัสผ่านใหม่
- UI ไม่มีฟอร์มสร้าง/ปิดใช้งานบัญชีทั่วไป; ใช้ Admin API สำหรับ lifecycle ดังกล่าว
- API Admin มี `PATCH /api/users/:id` สำหรับแก้ display name/Role/password/active และ `DELETE /api/users/:id` เป็น **ปิดใช้งาน** (`active=0`) ไม่ได้ลบแถว; ใช้ทดสอบใน staging เท่านั้น
- ทดสอบ duplicate username ต้องได้ HTTP 409; password ผิด/บัญชี inactive ต้อง Login ไม่ผ่าน
- เพิ่มแล้วลบเบอร์ส้ม/รูปแบบกล่อง/ประเภทตะกร้า/สาขาทดสอบใน Settings เท่าที่ UI อนุญาต ตรวจ `system_settings` และ `farm_state`; กล่อง/เบอร์ที่ถูกผูกกับสินค้าหรือ stock ต้องถูกปฏิเสธการลบ
- Realtime Sync URL เป็นข้อมูลตั้งค่าใน state; เปลี่ยนค่านี้ไม่ควรเปลี่ยน endpoint WebSocket `/api/events`

### 4.9 ผลทดสอบจริงบน Backend/TiDB (1 ธันวาคม 2026)

การทดสอบ CRUD ด้านล่างทำกับ API ที่ Deploy และตรวจแถวใน TiDB ก่อน cleanup; **ไม่ใช่การคลิก CRUD ผ่าน UI ทุกหน้า** ไม่มีการจ่าย/รับเงินจริงหรือเคลื่อนส้มจริง และการเปลี่ยน Role ที่เป็นข้อห้ามต้องตอบด้วย status ที่คาดไว้

| โมดูล | ผลที่ตรวจพบ |
|---|---|
| Claims | Order taker สร้าง/แก้เคสได้; Staff ถอนเคสไม่ได้ (403) |
| Transfers | Staff สร้าง/แก้รายการโยกทดสอบได้โดยใช้ 0 กก. |
| Payables | Admin สร้าง/แก้เจ้าหนี้ยอด 0 ที่ยังไม่จ่ายได้; Order taker เขียนไม่ได้ (403) |
| Refunds | Admin สร้าง/แก้รายการทดสอบยอด 0 ได้; ไม่ได้จ่ายเงิน |
| Harvest forecasts | Admin API สร้าง/แก้รายการได้; หน้าเว็บไม่มี UI จัดการ |
| Settings | Admin เพิ่ม/แก้ช่องทาง QA ได้และนำค่าทดสอบออกภายหลัง; Staff เขียนไม่ได้ (403) |
| Users | Admin สร้าง/แก้/ปิดใช้บัญชีได้; username ซ้ำตอบ 409, บัญชี inactive Login ไม่ผ่าน (401), Staff สร้างไม่ได้ (403); `DELETE` ปิดใช้ไม่ลบแถว |
| AR | สร้างออเดอร์ QA ยอด 0 และเปลี่ยนวันครบกำหนดได้; ไม่ได้รับชำระ |
| Role/API | ตรวจ access matrix 22 endpoints กับ Admin, Order taker และ Staff บน staging; role-filter ของ snapshot และการจำกัด API ลูกค้ามี unit tests |
| หน้าเว็บ/เมนู | Login แยก Browser context ทั้ง 3 Role แล้วตรวจเมนูที่แสดงและ Logout; ตรงกับตารางสิทธิ์หน้าเว็บ |

ก่อน cleanup ค่า `farm_state.revision`/จำนวน Audit เพิ่มจาก 37/64 เป็น 54/81; หลัง cleanup เป็น 61/88 เนื่องจาก cleanup เองสร้าง revision และ Audit เพิ่ม รายการทดสอบทางธุรกิจที่ถอดออกได้ (claim, transfer, payable, refund, forecast, order และ channel) ไม่เหลือหลังตรวจ ส่วนบัญชี QA ถูกปิดใช้งานและคงแถวไว้ และ Audit trail คงอยู่โดยตั้งใจ

Playwright E2E ล่าสุดผ่านครบ 12/12 บน UI HTML ปัจจุบัน ไม่มี test ถูก skip; ครอบคลุม Role/navigation, Login/Logout, timeout, การเพิ่มลูกค้าและ request snapshot แบบ mock, ตัวกรองวันส่ง, username ผู้สร้างบิลพร้อม `display_name`, ไม่มีฟังก์ชันวางแชท, คิวหนาแน่น และการเปลี่ยนรหัสผ่านจาก Settings รวมถึงการกลับหน้า Login เมื่อเปลี่ยนรหัส Admin ที่กำลังใช้. E2E ใช้ mock จึงไม่เขียน TiDB และไม่ใช่หลักฐาน CRUD ทุกโมดูลบน Production; การทดสอบ API/TiDB บน staging แยกบันทึกไว้ในหัวข้อ 4.9

## 5. CRUD ของข้อมูลทั้ง 27 ตาราง

**ความหมาย:** “เพิ่ม/แก้” หมายถึงทำผ่านหน้าเว็บหรือ API ที่ระบบกำหนด ส่วน “ลบ” อาจเป็นยกเลิก/ปิดใช้/ถอนรายการ ไม่ได้หมายถึง `DELETE` แถว SQL ทุกกรณี เครื่องหมาย “ไม่มี” หมายถึง UI ไม่มีฟังก์ชันนั้นโดยตั้งใจ

| ตาราง | เพิ่ม (Create) | แก้ (Update) | ลบ/ยกเลิก (Delete) |
|---|---|---|---|
| `users` | Admin ผ่าน `POST /api/users`; UI Settings ไม่ได้เพิ่ม Login จริง | API Admin `PATCH` เปลี่ยนชื่อ/role/password/active; ไม่มี UI lifecycle | API Admin `DELETE` ปิด `active=0`; ไม่ลบแถว |
| `sessions` | สร้างตอน Login | ไม่มี | Logout ลบ session; หมดอายุแล้วใช้ไม่ได้ |
| `farm_state` | สร้างตอน seed | ทุกการบันทึกหน้าเว็บเพิ่ม `revision` และเปลี่ยน JSON | ไม่มี; ห้ามลบ snapshot |
| `customer_app_state` | สร้างตอน initialize | หน้าเว็บบันทึก snapshot และเพิ่ม revision; ไม่แก้ JSON โดยตรง | ไม่มี; ห้ามลบ snapshot |
| `customers` | ลูกค้าใหม่จาก POS/ทะเบียน | Admin/Order taker แก้ข้อมูลลูกค้าผ่าน UI; ยอดซื้อ/ตะกร้าอัปเดตจาก flow | Admin ลบได้ตามข้อจำกัดยอดค้าง/บิลที่กำลังจัด |
| `orders` | รับออเดอร์/จอง/บิลโยก | แก้บิล, เปลี่ยนสถานะ, รับ AR, เลื่อนวันจ่าย | Admin ยกเลิกก่อนส่ง; เก็บเป็น `cancelled` ไม่ hard-delete |
| `order_items` | สร้างอัตโนมัติจากรายการสินค้าในบิล | แก้ผ่านแก้ไขบิล | ปรับใหม่จากบิล; ไม่มีลบแยกรายการใน DB |
| `stock_reservations` | สร้างอัตโนมัติตามส้ม/กล่องที่จัดสรร | แก้ตามการแก้/จัดสรรบิล | คืน/ยกเลิก reservation ตามสถานะบิล; ห้าม DML เอง |
| `products` | Admin สร้างสินค้า | ราคา/ช่องทางแก้ใน Pricing | ไม่มีปุ่มลบ/ปิดสินค้าใน UI ปัจจุบัน |
| `channel_pricing` | เพิ่มช่องทางและราคาเริ่มต้น | แก้ราคาในเมทริกซ์ | ไม่มีปุ่มลบช่องทาง/ราคา |
| `stock_lots` | Admin รับล็อต/Adjustment จาก Audit | ยอดคงเหลือเปลี่ยนจากขาย/ส่งออก/Audit | ไม่มีลบล็อต; ห้ามเปลี่ยนประวัติล็อต |
| `orange_kg_stock` | รับล็อตหรือ Audit เพิ่ม | ขาย/โยกออก/ส่งออก/Audit ปรับยอด | ไม่มีลบแยก; ลบเบอร์ได้เมื่อไม่มีสต็อก/สินค้าอ้างอิง |
| `inventory_boxes` | ตั้งค่าชนิดกล่อง/รับสต็อกเริ่มต้น | ยอดและต้นทุนตาม state/master data | ลบชนิดกล่องได้เมื่อยอด 0 และไม่มีสินค้าใช้ |
| `basket_inventory` | ตั้งค่าประเภทตะกร้า/จำนวนเริ่มต้น | รับ/คืน/ส่งตะกร้าและการตั้งค่าปรับยอด | ไม่มีลบยอดโดยตรง; ลบ master ได้เมื่อไม่ถูกใช้งาน |
| `box_stock` | เพิ่มชนิดกล่องหรือรับ stock | บิล/Audit ปรับจำนวน | ไม่มีลบยอดแยก; ลบชนิดได้เมื่อยอด 0 |
| `baskets` | ส่งตะกร้ากับบิล/รับล็อต | ส่งเพิ่ม ยกเลิกบิล หรือรับคืน | ไม่มีลบตะกร้าค้างโดยตรง; ใช้รับคืน |
| `basket_movements` | สร้างอัตโนมัติจากส่ง/รับ/คืนตะกร้า | ไม่มี; ประวัติเป็น append-only | ไม่มีปุ่มลบประวัติ |
| `payables` | ซื้อส้มแผงนอก/รายการเจ้าหนี้ | เลื่อน due date/บันทึกจ่าย | ไม่มีปุ่มลบหนี้; ใช้สถานะจ่ายและเก็บประวัติ |
| `claims` | เปิดเคสจากบิลที่ส่งแล้ว | ดำเนินการ/บันทึกผลแก้ | Admin ถอนเคสที่ยังไม่ดำเนินการได้; ไม่ใช้ SQL ลบ |
| `transfers` | Admin/Staff โยกส้มจากบิลเข้าเงื่อนไข | ไม่มีปุ่มแก้รายการโยก | ไม่มีปุ่มลบ; บิลโยกยกเลิกไม่ได้ |
| `refund_history` | Admin บันทึกคืนเงินจากแท็บ Finance | ไม่มี; ประวัติเงินคืนเป็น append-only | ไม่มีปุ่มลบ |
| `receiving_records` | บันทึกรับล็อต | ไม่มีหน้าจอแก้ประวัติรับเข้า | ไม่มีปุ่มลบ |
| `outbound_records` | บันทึกส่งออกส้ม | ไม่มีหน้าจอแก้ประวัติส่งออก | ไม่มีปุ่มลบ |
| `harvest_forecasts` | Admin API `/api/harvest-forecasts` เท่านั้น; ไม่มี UI | Admin API แทนที่รายการผ่าน PUT | ไม่มีหน้าลบ; การแก้รายการต้องทำใน staging ผ่าน API |
| `audit_logs` | ระบบเพิ่มจาก state update/การจัดการผู้ใช้ | ไม่มี; เป็น audit trail | ไม่มี; ห้ามลบหรือแก้ |
| `system_settings` | Seed สร้าง key ตั้งต้น | Settings เปลี่ยน `masterData`, `stockThresholds`, `salesChannels` | ไม่มี UI ลบ key; รายการ value บันทึกแบบ upsert |
| `schema_migrations` | Migration เพิ่ม version อัตโนมัติ | ไม่มี; version เป็นประวัติ migration | ไม่มี; ห้ามแก้/ลบ migration ที่ apply แล้ว |

### แนวทางทดสอบ Add / Edit / Delete อย่างปลอดภัย

- เลือกแถวที่สร้างขึ้นใน staging แล้วตรวจ `SELECT` ก่อนและหลังทุกการกระทำ
- ใช้ “แก้ไข” ผ่านหน้าจอของระบบ เช่น แก้สินค้าในบิล/แก้ราคา/เลื่อนวันจ่าย/ปรับ stock ด้วย Audit ไม่แก้ตาราง projection โดยตรง
- ใช้ “ลบ” เฉพาะการกระทำที่ UI รองรับ เช่น ยกเลิกบิลก่อนส่ง, ถอนเคสเปิด, ปิดบัญชีผู้ใช้, ลบ master data ที่ไม่ถูกอ้างอิง
- ตารางประวัติและรายการที่ UI ไม่มีปุ่มลบ ให้ทดสอบว่าไม่มีการลบ/แก้ย้อนหลัง และคืนฐาน staging จาก snapshot เมื่อจบชุด
- ไม่ถือว่า “ไม่มีปุ่มลบ” เป็นข้อผิดพลาด; เป็นข้อจำกัดเพื่อรักษาประวัติและความสอดคล้องของบัญชี/สต็อก

## 6. SQL ตรวจสอบข้อมูลทุกตาราง (อ่านอย่างเดียว)

เลือกฐานที่ถูกต้องก่อน รัน query หลังจด ID จากหน้าเว็บแล้วเปลี่ยน `'<ID>'` ให้เป็น ID จริงจากรายการทดสอบ อย่ารัน query ที่เลือกข้อมูลลับ และอย่าแชร์ `password_hash` หรือ `token_hash`

### บัญชีและ snapshot

```sql
SELECT user_id, username, display_name, role, active, created_at, updated_at
FROM users ORDER BY username;

SELECT session_id, user_id, expires_at, created_at
FROM sessions ORDER BY created_at DESC LIMIT 20;

SELECT state_id, revision, updated_by, updated_at
FROM farm_state WHERE state_id = 'main';

SELECT state_id, revision, updated_by, updated_at
FROM customer_app_state WHERE state_id = 'main';

SELECT version, applied_at
FROM schema_migrations ORDER BY applied_at;
```

### ลูกค้าและออเดอร์

```sql
SELECT customer_id, name, phone, lifetime_orders, lifetime_sales,
       outstanding_baskets, claim_credit_balance, created_at, updated_at
FROM customers WHERE name LIKE 'QA-%' ORDER BY created_at DESC LIMIT 30;

SELECT order_id, created_by_username, customer_id, customer_name, channel, total_amount,
       payment_method, payment_status, deposit, remaining_due, pre_order,
       allocated, status, cancelled_at, created_at, updated_at
FROM orders WHERE order_id = '<เลขบิล>' OR customer_name LIKE 'QA-%'
ORDER BY created_at DESC LIMIT 30;

SELECT order_id, item_index, item_id, product_id, name, quantity, unit,
       unit_price, kg_per_unit, line_total
FROM order_items WHERE order_id = '<เลขบิล>' ORDER BY item_index;

SELECT reservation_id, order_id, allocation_type, lot_id, grade, box_type,
       quantity, status
FROM stock_reservations WHERE order_id = '<เลขบิล>';
```

### สินค้าและคลัง

```sql
SELECT product_id, name, format, grade, unit, kg_per_unit, box_stock_key, active
FROM products WHERE name LIKE 'QA-%' ORDER BY product_id;

SELECT product_id, channel, unit_price, updated_at
FROM channel_pricing ORDER BY product_id, channel;

SELECT lot_id, source, received_at, expires_at, received_kg, remaining_kg,
       remaining_kg_by_grade, cost_per_kg, cost_by_grade, basket_count
FROM stock_lots ORDER BY received_at DESC, lot_id LIMIT 30;

SELECT grade, quantity_kg, updated_at FROM orange_kg_stock ORDER BY grade;
SELECT box_type, quantity, unit_cost, updated_at FROM inventory_boxes ORDER BY box_type;
SELECT box_type, quantity, updated_at FROM box_stock ORDER BY box_type;

SELECT basket_id, customer_id, customer_name, quantity_outstanding, last_movement
FROM baskets ORDER BY customer_name;
```

### ประวัติคลัง การเงิน และการปฏิบัติงาน

```sql
SELECT receiving_id, lot_id, source, supplier, received_at, received_kg,
       basket_count, cost_amount, payable_id
FROM receiving_records ORDER BY created_at DESC LIMIT 30;

SELECT outbound_id, outbound_type, destination, outbound_date,
       orange_kg, basket_count
FROM outbound_records ORDER BY created_at DESC LIMIT 30;

SELECT movement_id, basket_id, customer_id, customer_name, movement_type,
       quantity, movement_date
FROM basket_movements ORDER BY created_at DESC LIMIT 30;

SELECT payable_id, payable_type, supplier, description, amount,
       payable_date, due_date, paid, paid_at
FROM payables ORDER BY created_at DESC LIMIT 30;

SELECT claim_id, order_id, customer_id, issue, action, amount, status,
       resolution, resolution_amount, claim_date, resolved_at
FROM claims ORDER BY created_at DESC LIMIT 30;

SELECT transfer_id, source_order_id, destination_order_id, destination,
       orange_kg, transfer_date
FROM transfers ORDER BY created_at DESC LIMIT 30;

SELECT refund_id, order_id, customer_id, customer_name, amount, refund_date, method
FROM refund_history ORDER BY created_at DESC LIMIT 30;

SELECT forecast_id, expected_date, estimated_kg, grade_allocations,
       source, status, received_lot_id
FROM harvest_forecasts ORDER BY expected_date DESC LIMIT 30;

SELECT audit_id, actor_user_id, action, entity_type, entity_id, created_at
FROM audit_logs ORDER BY created_at DESC LIMIT 50;

SELECT setting_key, updated_by, updated_at
FROM system_settings ORDER BY setting_key;
```

### สรุปจำนวน record ทั้ง 27 ตาราง

ใช้ query นี้ตรวจจำนวนแถวเพื่อเทียบ baseline; ใช้เฉพาะตารางที่มีใน migration ปัจจุบัน:

```sql
SELECT 'users' AS table_name, COUNT(*) AS row_count FROM users
UNION ALL SELECT 'sessions', COUNT(*) FROM sessions
UNION ALL SELECT 'farm_state', COUNT(*) FROM farm_state
UNION ALL SELECT 'customer_app_state', COUNT(*) FROM customer_app_state
UNION ALL SELECT 'customers', COUNT(*) FROM customers
UNION ALL SELECT 'orders', COUNT(*) FROM orders
UNION ALL SELECT 'order_items', COUNT(*) FROM order_items
UNION ALL SELECT 'stock_reservations', COUNT(*) FROM stock_reservations
UNION ALL SELECT 'products', COUNT(*) FROM products
UNION ALL SELECT 'channel_pricing', COUNT(*) FROM channel_pricing
UNION ALL SELECT 'stock_lots', COUNT(*) FROM stock_lots
UNION ALL SELECT 'orange_kg_stock', COUNT(*) FROM orange_kg_stock
UNION ALL SELECT 'inventory_boxes', COUNT(*) FROM inventory_boxes
UNION ALL SELECT 'basket_inventory', COUNT(*) FROM basket_inventory
UNION ALL SELECT 'box_stock', COUNT(*) FROM box_stock
UNION ALL SELECT 'baskets', COUNT(*) FROM baskets
UNION ALL SELECT 'basket_movements', COUNT(*) FROM basket_movements
UNION ALL SELECT 'payables', COUNT(*) FROM payables
UNION ALL SELECT 'claims', COUNT(*) FROM claims
UNION ALL SELECT 'transfers', COUNT(*) FROM transfers
UNION ALL SELECT 'refund_history', COUNT(*) FROM refund_history
UNION ALL SELECT 'receiving_records', COUNT(*) FROM receiving_records
UNION ALL SELECT 'outbound_records', COUNT(*) FROM outbound_records
UNION ALL SELECT 'harvest_forecasts', COUNT(*) FROM harvest_forecasts
UNION ALL SELECT 'audit_logs', COUNT(*) FROM audit_logs
UNION ALL SELECT 'system_settings', COUNT(*) FROM system_settings
UNION ALL SELECT 'schema_migrations', COUNT(*) FROM schema_migrations;
```

## 7. ตัวอย่าง SQL เพิ่ม/แก้/ลบแบบย้อนกลับได้

ตัวอย่างนี้ทดสอบ DML กับ `customers` ใน **ฐานทดสอบเฉพาะ** ภายใน transaction แล้วจบด้วย `ROLLBACK` เพื่อไม่เก็บข้อมูล ใช้ ID/เบอร์ QA ที่ไม่ซ้ำ และอย่าเปิดหน้าเว็บ/เขียนข้อมูลพร้อมกันระหว่างทดสอบ

```sql
-- ตรวจ DATABASE() ก่อน และยืนยันว่าเป็นฐานทดสอบเท่านั้น
SELECT DATABASE() AS selected_database;

START TRANSACTION;

-- CREATE
INSERT INTO customers (
  customer_id, name, phone, address, outstanding_baskets,
  lifetime_orders, lifetime_sales, claim_credit_balance, price_history
) VALUES (
  'QA-CRUD-20261201-01', 'QA CRUD', '09999990001', 'ที่อยู่ทดสอบ',
  0, 0, 0, 0, JSON_ARRAY()
);
SELECT customer_id, name, phone
FROM customers WHERE customer_id = 'QA-CRUD-20261201-01';

-- UPDATE
UPDATE customers
SET name = 'QA CRUD แก้ไข'
WHERE customer_id = 'QA-CRUD-20261201-01';
SELECT customer_id, name
FROM customers WHERE customer_id = 'QA-CRUD-20261201-01';

-- DELETE เฉพาะ record ที่สร้างใน transaction นี้
DELETE FROM customers
WHERE customer_id = 'QA-CRUD-20261201-01';
SELECT COUNT(*) AS rows_after_delete
FROM customers WHERE customer_id = 'QA-CRUD-20261201-01';

-- ย้อนคืนทุกอย่าง (รวม INSERT/UPDATE/DELETE)
ROLLBACK;
```

หลัง `ROLLBACK` ควรได้ `rows_after_delete = 0` ก่อน rollback และ query ภายหลัง rollback ก็ยังไม่พบ record นี้ ตัวอย่างนี้ทดสอบความสามารถ SQL เท่านั้น **ไม่ได้ทดสอบ flow แอป** และห้ามคัดลอกไปใช้กับ production

## 8. เกณฑ์ผ่านและทำความสะอาดข้อมูลทดสอบ

### เกณฑ์ผ่าน

- Health ทั้งสองปลายทางตอบ HTTP 200
- Login/Logout และการซ่อน/แสดงเมนูตาม Role ทำงานตามที่ตรวจ; การจำกัดข้อมูลอ่านผ่าน API ยังไม่ครบตาม Role
- หน้าแจ้งการบันทึกสำเร็จ ไม่มี sync error และ revision ของ snapshot เพิ่มตาม state write
- สร้าง/แก้/ยกเลิกบิลแล้ว `orders`, `order_items`, reservations, stock และยอดลูกค้าสอดคล้องกัน
- พรีออเดอร์ก่อนจัดสรรไม่ตัดสต็อก; หลังจัดสรรมี reservation และลด stock
- ประวัติรับ/ส่ง/ตะกร้า/เคลม/โยก/คืนเงินตรงกับการกระทำ และยอดบัญชีเปลี่ยนถูกต้อง
- รีเฟรชแล้วข้อมูลยังอยู่; SQL ตรวจพบแถวใน TiDB ไม่ใช่เพียง localStorage
- Audit เก็บผู้กระทำ/เวลา; ไม่มีการเปิดเผย password hash หรือ session token

### Cleanup

- ปิดบัญชี QA ผ่าน API Admin ใน staging หรือคืนฐานทดสอบจาก snapshot
- เคลียร์ test data ด้วยวิธี reset/restore ที่ผู้ดูแลฐานทดสอบอนุมัติเท่านั้น
- อย่าลบแถว `orders`, `order_items`, `audit_logs`, reservations หรือยอด stock ด้วย SQL เพื่อ “เก็บงาน”; ใช้การคืน snapshot staging
- ตรวจซ้ำ revision ของ `customer_app_state`/`farm_state`, จำนวนแถว และ stock ก่อนส่งรายงานว่า test ผ่าน

### ถ้าไม่ผ่าน

บันทึกวันเวลา, Role, หน้าที่ทดสอบ, เลข ID/เลขบิล QA, HTTP status/error, revision ก่อน-หลัง และผล `SELECT` ที่เกี่ยวข้อง ห้ามแนบไฟล์ `.env`, รหัสผ่าน, password hash, cookie หรือ token ในรายงาน

## ไฟล์อ้างอิง

- หน้าเว็บจริงและเมนู/Role: `index.html`
- API snapshot และสิทธิ์: `backend/src/routes/customerStateRoutes.js`, `backend/src/routes/stateModuleRoutes.js`
- Projection snapshot → ERP: `backend/src/services/customerAppStateProjection.js`
- transaction และ normalized-table sync: `backend/src/db/farmStateRepository.js`
- API ผู้ใช้: `backend/src/routes/usersRoutes.js`, `backend/src/controllers/usersController.js`
- schema/migration: `backend/sql/schema.sql`, `backend/sql/migrations/`
- E2E fixture: `tests/e2e.spec.js`
