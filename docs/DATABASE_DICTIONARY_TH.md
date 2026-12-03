# พจนานุกรมฐานข้อมูล TiDB — Orange Farm

เอกสารประกอบ [คู่มือใช้งานระบบ](../USER_GUIDE_TH.md)
อ้างอิง `backend/sql/schema.sql` และ migrations `001`–`006`; ตรวจทานเมื่อ 3 ธันวาคม 2026

## ขอบเขตและวิธีอ่าน

ฐานข้อมูลมี 27 ตาราง ได้แก่ตารางที่ประกาศใน schema/migrations 26 ตาราง และ `schema_migrations` ที่ migration runner สร้างขึ้น ตาราง `customers` ยังได้รับ `claim_credit_balance` จาก migration runner หากเป็นฐานเดิมที่ยังไม่มีคอลัมน์นี้

หน้าเว็บที่ Deploy ใช้ `index.html` และอ่าน/บันทึกข้อมูลธุรกิจหลักผ่าน `GET/PUT /api/customer-state`. เมื่อบันทึก Backend จะตรวจ session, role และ revision; จากนั้นภายใน transaction จะบันทึก snapshot, ปรับ `farm_state`, สร้าง projection ในตาราง ERP และเขียน audit ตาม flow ที่เกี่ยวข้อง

ข้อมูลที่ API ส่งกลับถูกกรองตาม Role; `usersDatabase` ใช้รายชื่อจากตาราง `users` โดยไม่ส่งรหัสผ่าน และ migration `006` ล้างค่ารหัสผ่านเก่าที่เคยอยู่ใน snapshot. ข้อมูลลูกค้ายังอยู่ใน snapshot ร่วมเพื่อรองรับการเปิดออเดอร์ทุก Role

- `customer_app_state.state_json` คือ snapshot ต้นทางของหน้าเว็บ HTML
- `farm_state.state_json` คือ ERP snapshot ที่ Backend สร้าง/อัปเดตควบคู่กับการ sync
- ตาราง ERP เช่น `orders`, `customers`, `stock_lots` เป็นรูปแบบแยกตารางสำหรับ API, รายงาน และ SQL ตรวจสอบ
- การแก้ตาราง ERP ด้วย SQL โดยตรงอาจทำให้ค่าขัดกับ snapshot; ใช้หน้าเว็บ/API ที่กำหนด
- ตารางไม่ได้ประกาศ Foreign Key constraints ใน SQL ปัจจุบัน ความสัมพันธ์ในเอกสารนี้เป็นความสัมพันธ์เชิงตรรกะที่เชื่อมด้วย ID และดูแลโดย Backend
- JSON หมายถึงข้อมูลหลายค่า/โครงสร้างซึ่งเก็บในคอลัมน์ JSON; `NULL` หมายถึงไม่มีค่า/ไม่เกี่ยวข้องตามกรณี ส่วน `created_at`/`updated_at` เป็นเวลาสร้าง/แก้ไข
- ชื่อคอลัมน์ในตารางด้านล่างสะกดตรงกับฐานข้อมูลจริง; วงเล็บหลังชื่อคือชนิดข้อมูล

## เส้นทางข้อมูลจากหน้าเว็บถึงฐานข้อมูล

```text
Login → users → sessions
  ↓
หน้าเว็บ index.html → GET /api/customer-state → customer_app_state
  ↓ ทำรายการ + ส่ง revision ล่าสุด
PUT /api/customer-state → ตรวจสิทธิ์/ตรวจ revision → TiDB transaction
  ├─ update customer_app_state
  ├─ map UI state → farm_state
  ├─ sync ตาราง ERP (ลูกค้า/สินค้า/ล็อต/บิล/การเงิน/ประวัติ)
  └─ audit_logs → commit → แจ้ง realtime /api/events
```

### หน้าจอหลักสัมพันธ์กับตารางใด

| หน้า/งานบนเว็บ | ข้อมูลที่เกี่ยวข้องใน TiDB | ผลที่เห็นในหน้าเว็บ |
|---|---|---|
| Login/ชื่อผู้ใช้ | `users`, `sessions` | role ที่เข้าได้, display name, สถานะ session |
| รับออเดอร์/POS และทะเบียนลูกค้า | `customer_app_state`, `customers`, `products`, `channel_pricing`, `orders`, `order_items`, `stock_reservations`, `baskets`, `basket_movements` | ลูกค้า/สินค้า/ราคา, รายการบิล, ผู้สร้าง, จำนวนส้มและกล่องที่จอง, ตะกร้าค้าง |
| จอคิวแพ็ค/รายการออเดอร์/แฟ้มประวัติ | `orders`, `order_items` | สถานะคิว, วันส่ง, ยอดเงิน, รายการสินค้า และประวัติการเปลี่ยนแปลงใน snapshot/audit |
| รับส้มเข้า/ล็อต FIFO/ส่งออก | `stock_lots`, `orange_kg_stock`, `receiving_records`, `outbound_records`, `payables`, `basket_inventory` | จำนวนส้มแยกเบอร์, ล็อตและต้นทุนคงเหลือ, ประวัติรับ/ส่ง, เจ้าหนี้และตะกร้า |
| กล่อง/ตะกร้า | `inventory_boxes`, `box_stock`, `basket_inventory`, `baskets`, `basket_movements` | คงเหลือกล่อง, ประเภทตะกร้าและจำนวนตะกร้าที่ค้างตามลูกค้า/รายการเคลื่อนไหว |
| เคลม/คืนเงิน/โยกส้ม | `claims`, `refund_history`, `transfers`, `orders`, `customers` | เคสและผลแก้ไข, ยอดคืน, ต้นทาง/ปลายทาง และน้ำหนักที่โยก |
| พรีออเดอร์/คาดการณ์ผลผลิต | `orders`, `stock_reservations`, `harvest_forecasts`, `stock_lots` | บิลที่ยังไม่จัดสรร, การจองสต็อกเมื่อจัดสรร, แผนผลผลิตและล็อตรับเข้า |
| AP/AR/ยอดขาย | `payables`, `orders`, `refund_history`, `claims`, `stock_lots` | เจ้าหนี้, ลูกหนี้/การชำระในหัวบิล, ยอดรับเงินจริงและต้นทุน |
| Audit/ตั้งค่าระบบ | `audit_logs`, `system_settings`, `farm_state`, `customer_app_state` | ผู้ทำรายการและประวัติ, ค่าตั้งต้น/ช่องทาง และ revision ของ snapshot |

### สถานะบิลที่เห็นใน UI

`orders.status` เป็นสถานะใน projection สำหรับตรวจ/รายงาน: `pending` หรือ `packing` = กำลังจัด, `ready` = จัดเสร็จรอส่ง, `shipped` หรือ `completed` = จัดส่งแล้ว, `cancelled` = ยกเลิก. หน้า HTML อ่าน state หลักจาก snapshot และ Backend sync สถานะไปยัง `orders`.

## รายละเอียดทุกตารางและทุกคอลัมน์

### 1. `users` — บัญชีผู้ใช้สำหรับ Login

เชื่อมกับ `sessions.user_id` และ `audit_logs.actor_user_id`. `password_hash` เป็น hash ไม่ใช่รหัสผ่าน; ห้ามส่งออกหรือแชร์

| คอลัมน์ | ความหมาย |
|---|---|
| `user_id` (VARCHAR) | รหัสบัญชีหลัก |
| `username` (VARCHAR) | ชื่อ Login; ไม่ซ้ำ |
| `display_name` (VARCHAR) | ชื่อแสดงบนหน้าเว็บ/ผู้รับบิล |
| `password_hash` (VARCHAR) | รหัสผ่านที่ hash ด้วย scrypt |
| `role` (VARCHAR) | บทบาท `admin`, `order_taker` หรือ `staff` |
| `active` (TINYINT) | เปิด/ปิดการ Login |
| `created_at` (TIMESTAMP) | เวลาสร้างบัญชี |
| `updated_at` (TIMESTAMP) | เวลาแก้บัญชีล่าสุด |

### 2. `sessions` — เซสชัน Login

เชื่อม `user_id` กับ `users.user_id`; เก็บ hash ของ token แทน token จริง ใช้ระบุ session ที่ยังไม่หมดอายุ

| คอลัมน์ | ความหมาย |
|---|---|
| `session_id` (VARCHAR) | รหัส session |
| `user_id` (VARCHAR) | บัญชีเจ้าของ session |
| `token_hash` (CHAR) | SHA-256 hash ของ token ใน cookie; เป็นข้อมูลลับ ห้ามแชร์ |
| `expires_at` (DATETIME) | เวลาหมดอายุ session |
| `created_at` (TIMESTAMP) | เวลา Login/สร้าง session |

### 3. `customers` — ทะเบียนลูกค้า

เชื่อมกับ `orders.customer_id`, `baskets.customer_id`, `basket_movements.customer_id`, `claims.customer_id` และ `refund_history.customer_id`

| คอลัมน์ | ความหมาย |
|---|---|
| `customer_id` (VARCHAR) | รหัสลูกค้าหลัก |
| `name` (VARCHAR) | ชื่อลูกค้า/ร้าน |
| `phone` (VARCHAR) | เบอร์ติดต่อ; มี unique index |
| `address` (TEXT) | ที่อยู่จัดส่ง |
| `outstanding_baskets` (INT) | จำนวนตะกร้าค้างรวมของลูกค้า |
| `lifetime_orders` (INT) | จำนวนบิลสะสม |
| `lifetime_sales` (DECIMAL) | ยอดขายสะสมตามข้อมูลลูกค้า |
| `claim_credit_balance` (DECIMAL) | เครดิตเคลมคงเหลือ; เพิ่มโดย migration runner |
| `price_history` (JSON) | ประวัติ/ค่าราคาที่เกี่ยวข้องกับลูกค้า |
| `created_at` (TIMESTAMP) | เวลาสร้างทะเบียน |
| `updated_at` (TIMESTAMP) | เวลาแก้ทะเบียนล่าสุด |

### 4. `products` — สินค้าและสูตรตัดสต็อก

ราคาแต่ละช่องทางมีสำเนาใน `channel_pricing`; สินค้าในบิลอ้าง `product_id` จาก `order_items`

| คอลัมน์ | ความหมาย |
|---|---|
| `product_id` (VARCHAR) | รหัสสินค้า |
| `name` (VARCHAR) | ชื่อ/ป้ายสินค้าใน POS |
| `format` (VARCHAR) | รูปแบบสินค้า เช่น ชั่งกิโล/กล่อง |
| `grade` (VARCHAR) | เบอร์ส้มหลัก ถ้ามีเบอร์เดียว |
| `grade_allocations` (JSON) | สูตรแบ่งส้มหลายเบอร์สำหรับสินค้าคละ |
| `unit` (VARCHAR) | หน่วยขาย เช่น กก. หรือกล่อง |
| `kg_per_unit` (DECIMAL) | น้ำหนักส้มที่ใช้ต่อหนึ่งหน่วยสินค้า |
| `box_stock_key` (VARCHAR) | ชนิดกล่องที่ตัดเมื่อขาย; ว่างถ้าไม่ใช้กล่อง |
| `prices_by_channel` (JSON) | แผนที่ราคาตามช่องทางใน state projection |
| `active` (TINYINT) | สินค้าเปิดขายหรือไม่ |
| `created_at` (TIMESTAMP) | เวลาสร้างสินค้า |
| `updated_at` (TIMESTAMP) | เวลาแก้สินค้าล่าสุด |

### 5. `channel_pricing` — ราคาสินค้าแยกช่องทาง

เชิงตรรกะเชื่อม `product_id` กับ `products.product_id`; Primary Key เป็นคู่ `(product_id, channel)`

| คอลัมน์ | ความหมาย |
|---|---|
| `product_id` (VARCHAR) | สินค้าที่กำหนดราคา |
| `channel` (VARCHAR) | รหัสช่องทาง เช่น `general`, `themall` |
| `unit_price` (DECIMAL) | ราคาต่อหน่วยของสินค้าสำหรับช่องทางนี้ |
| `updated_at` (TIMESTAMP) | เวลาแก้ราคา |

### 6. `stock_lots` — ล็อตส้มและ FIFO

ล็อตถูกใช้โดย `stock_reservations.lot_id`, `receiving_records.lot_id`; ใช้ยอดคงเหลือแยกเบอร์และต้นทุนคำนวณสต็อก/ต้นทุนสินค้า

| คอลัมน์ | ความหมาย |
|---|---|
| `lot_id` (VARCHAR) | รหัสล็อตหลัก |
| `lot_no` (VARCHAR) | เลขล็อตที่แสดงบนหน้าเว็บ; เพิ่มโดย migration 004 |
| `closed_manual` (TINYINT) | ล็อตถูกปิดด้วยมือหรือไม่ |
| `source` (VARCHAR) | แหล่งรับส้ม เช่น สวนเรา/แผงนอก |
| `received_at` (DATE) | วันที่รับล็อต |
| `expires_at` (DATE) | วันหมดอายุ/วันสิ้นสุดที่ใช้ประกอบการจัดการล็อต |
| `received_kg` (DECIMAL) | น้ำหนักรับเข้ารวมทุกเบอร์ |
| `remaining_kg` (DECIMAL) | น้ำหนักคงเหลือรวม |
| `received_kg_by_grade` (JSON) | น้ำหนักรับเข้าแยกเบอร์ |
| `remaining_kg_by_grade` (JSON) | น้ำหนักคงเหลือแยกเบอร์ |
| `cost_per_kg` (DECIMAL) | ต้นทุนต่อกิโลกรัมแบบรวม ถ้ามี |
| `cost_by_grade` (JSON) | ต้นทุนต่อกิโลกรัมแยกเบอร์ |
| `basket_count` (INT) | จำนวนตะกร้าที่ติดมากับล็อต |
| `created_at` (TIMESTAMP) | เวลาสร้างแถวล็อต |

### 7. `orange_kg_stock` — ยอดส้มรวมแยกเบอร์

ยอดภาพรวม/ตัวเลขสะดวกอ่าน; รายละเอียดต้นทาง FIFO อยู่ใน `stock_lots`

| คอลัมน์ | ความหมาย |
|---|---|
| `grade` (VARCHAR) | เบอร์ส้มหรือเกรด; Primary Key |
| `quantity_kg` (DECIMAL) | จำนวนส้มคงเหลือหน่วยกิโลกรัม |
| `updated_at` (TIMESTAMP) | เวลาเปลี่ยนยอดล่าสุด |

### 8. `inventory_boxes` — ยอดกล่องพร้อมต้นทุน/เกณฑ์เตือน

| คอลัมน์ | ความหมาย |
|---|---|
| `box_type` (VARCHAR) | รหัสชนิดกล่อง; Primary Key |
| `quantity` (INT) | จำนวนกล่องใน projection สต็อก |
| `unit_cost` (DECIMAL) | ต้นทุนต่อกล่อง |
| `maximum` (INT) | ความจุ/ยอดสูงสุดที่ตั้งไว้; migration 004 |
| `min_alert` (INT) | ยอดขั้นต่ำที่ใช้เตือนของใกล้หมด; migration 004 |
| `updated_at` (TIMESTAMP) | เวลาเปลี่ยนยอด/ข้อมูลล่าสุด |

### 9. `box_stock` — จำนวนกล่องสำหรับตัดจากบิล

สต็อกกล่องแยกตามประเภท; การจองสัมพันธ์กับ `stock_reservations.box_type`

| คอลัมน์ | ความหมาย |
|---|---|
| `box_type` (VARCHAR) | รหัสชนิดกล่อง; Primary Key |
| `quantity` (INT) | จำนวนกล่องคงเหลือ |
| `updated_at` (TIMESTAMP) | เวลาเปลี่ยนยอดล่าสุด |

### 10. `basket_inventory` — คลังประเภทตะกร้า

| คอลัมน์ | ความหมาย |
|---|---|
| `basket_type` (VARCHAR) | รหัสประเภทตะกร้า; Primary Key |
| `name` (VARCHAR) | ชื่อที่แสดง |
| `category` (VARCHAR) | กลุ่ม/ประเภทตะกร้า |
| `quantity` (INT) | จำนวนในคลัง |
| `maximum` (INT) | ความจุ/ยอดสูงสุดที่ตั้งไว้ |
| `min_alert` (INT) | ระดับต่ำสุดสำหรับแจ้งเตือน |
| `in_use` (INT) | จำนวนที่ถูกใช้งาน/หมุนเวียน |
| `updated_at` (TIMESTAMP) | เวลาแก้ข้อมูลล่าสุด |

### 11. `baskets` — ยอดตะกร้าค้างตามจุด/ลูกค้า

เชื่อมเชิงตรรกะกับ `customers.customer_id`; ประวัติการเปลี่ยนจำนวนอยู่ใน `basket_movements`

| คอลัมน์ | ความหมาย |
|---|---|
| `basket_id` (VARCHAR) | รหัสระเบียนยอดตะกร้าค้าง |
| `customer_id` (VARCHAR) | รหัสลูกค้าหรือจุดที่ผูกยอด |
| `customer_name` (VARCHAR) | ชื่อลูกค้า/จุดที่แสดง |
| `quantity_outstanding` (INT) | จำนวนตะกร้าที่ยังไม่ได้คืน |
| `last_movement` (DATE) | วันที่มีการเคลื่อนไหวล่าสุด |
| `updated_at` (TIMESTAMP) | เวลาอัปเดตระเบียนล่าสุด |

### 12. `basket_movements` — ประวัติส่ง/รับคืนตะกร้า

| คอลัมน์ | ความหมาย |
|---|---|
| `movement_id` (VARCHAR) | รหัสเหตุการณ์ตะกร้า |
| `basket_id` (VARCHAR) | ระเบียนยอดตะกร้าที่สัมพันธ์กัน |
| `customer_id` (VARCHAR) | ลูกค้าหรือจุดที่ทำรายการ |
| `customer_name` (VARCHAR) | ชื่อที่บันทึกไว้ ณ เวลาทำรายการ |
| `movement_type` (VARCHAR) | ประเภท เช่น ส่งออก/รับคืน |
| `quantity` (INT) | จำนวนตะกร้าในเหตุการณ์นี้ |
| `movement_date` (DATE) | วันที่เกิดเหตุการณ์ |
| `created_at` (TIMESTAMP) | เวลาบันทึกเหตุการณ์ |

### 13. `orders` — หัวบิลและสถานะงาน

เชื่อม `customer_id` กับ `customers`; รายละเอียดแถวสินค้าอยู่ `order_items`; reservation อยู่ `stock_reservations`. ไม่มี AR table แยก—ยอดและสถานะรับเงินอยู่ในหัวบิลนี้

| คอลัมน์ | ความหมาย |
|---|---|
| `order_id` (VARCHAR) | เลขบิลหลัก |
| `customer_id` (VARCHAR) | รหัสลูกค้าหรือ `walk-in` |
| `customer_name` (VARCHAR) | ชื่อลูกค้าที่ snapshot ไว้กับบิล |
| `customer_phone` (VARCHAR) | เบอร์ติดต่อที่บันทึกบนบิล |
| `customer_address` (TEXT) | ที่อยู่จัดส่งที่บันทึกบนบิล |
| `channel` (VARCHAR) | ช่องทางขายของบิล |
| `created_by_username` (VARCHAR) | username ผู้สร้าง; เพิ่มโดย migration 005 |
| `order_date` (DATE) | วันที่ออกบิล |
| `delivery_date` (DATE) | วันที่นัดส่ง |
| `boxes` (INT) | จำนวนกล่องที่เกี่ยวข้องกับบิล |
| `basket_count` (INT) | จำนวนตะกร้าที่ส่งพร้อมบิล |
| `orange_kg` (DECIMAL) | น้ำหนักส้มรวมของบิล |
| `total_amount` (DECIMAL) | ยอดสุทธิในบิล |
| `cost_of_goods` (DECIMAL) | ต้นทุนส้ม/สินค้า |
| `box_cost_of_goods` (DECIMAL) | ต้นทุนกล่อง |
| `subtotal` (DECIMAL) | ยอดก่อนส่วนลด/ค่าส่งตามสูตรหน้าเว็บ |
| `discount` (DECIMAL) | ส่วนลด |
| `delivery_fee` (DECIMAL) | ค่าจัดส่ง |
| `payment_method` (VARCHAR) | วิธีชำระ เช่น เงินสด/เครดิต |
| `payment_status` (VARCHAR) | สถานะรับชำระ เช่น จ่ายแล้ว/ค้าง |
| `deposit` (DECIMAL) | เงินมัดจำหรือเงินที่รับแล้ว |
| `remaining_due` (DECIMAL) | ยอดคงค้างที่ต้องเก็บเพิ่ม |
| `due_date` (DATE) | วันครบกำหนดชำระ |
| `pre_order` (TINYINT) | เป็นบิลพรีออเดอร์หรือไม่ |
| `allocated` (TINYINT) | พรีออเดอร์ถูกจัดสรรสต็อกแล้วหรือไม่ |
| `status` (VARCHAR) | สถานะงาน: packing/ready/shipped/completed/cancelled ฯลฯ |
| `items` (JSON) | สำเนารายการสินค้าในบิลแบบ JSON |
| `stock_reservation_ledger` (JSON) | บัญชีรายการจองล็อตส้ม/กล่องของบิล |
| `transfer_order` (TINYINT) | บิลนี้เกิดจากการโยกส้มหรือไม่ |
| `transferred_in_kg` (DECIMAL) | ปริมาณรับโอนเข้าบิล |
| `transferred_out_kg` (DECIMAL) | ปริมาณโอนออกจากบิล |
| `refund_due` (DECIMAL) | ยอดคืนเงินที่เกี่ยวข้องกับบิล |
| `refund_status` (VARCHAR) | สถานะคืนเงิน |
| `refunded_at` (DATE) | วันที่บันทึกว่าคืนเงิน |
| `cancelled_at` (DATE) | วันที่ยกเลิกบิล |
| `created_at` (TIMESTAMP) | เวลาสร้างแถวบิล |
| `updated_at` (TIMESTAMP) | เวลาแก้ไขบิลล่าสุด |

### 14. `order_items` — รายการสินค้าแยกแถวในบิล

เชื่อมด้วย `order_id` กับ `orders.order_id`; Primary Key เป็นคู่ `(order_id, item_index)`

| คอลัมน์ | ความหมาย |
|---|---|
| `order_id` (VARCHAR) | เลขบิลเจ้าของรายการ |
| `item_index` (INT) | ลำดับรายการในบิล |
| `item_id` (VARCHAR) | รหัสสินค้า/รายการ ณ เวลาขาย |
| `product_id` (VARCHAR) | รหัส master product ถ้าจับคู่สินค้าได้ |
| `name` (VARCHAR) | ชื่อสินค้าที่แสดง/ขาย |
| `quantity` (DECIMAL) | จำนวนขาย |
| `unit` (VARCHAR) | หน่วยขาย |
| `unit_price` (DECIMAL) | ราคาต่อหน่วย |
| `kg_per_unit` (DECIMAL) | สูตรน้ำหนักส้มต่อหน่วย |
| `line_total` (DECIMAL) | ยอดรวมของบรรทัด |
| `details` (JSON) | รายละเอียด/สูตรสินค้าเพิ่มเติม ณ เวลาขาย |

### 15. `stock_reservations` — บัญชีจองส้มและกล่อง

เชื่อมกับบิลและล็อตด้วย `order_id`, `lot_id`; เป็น ledger ที่ช่วยตรวจว่าบิลตัดสต็อกจากแหล่งใด

| คอลัมน์ | ความหมาย |
|---|---|
| `reservation_id` (VARCHAR) | รหัสรายการจอง |
| `order_id` (VARCHAR) | บิลที่จองสต็อก |
| `allocation_type` (VARCHAR) | ประเภทที่จอง เช่น orange หรือ box |
| `lot_id` (VARCHAR) | ล็อตส้มที่ใช้; ว่างเมื่อเป็นกล่อง |
| `grade` (VARCHAR) | เบอร์ส้มที่จอง |
| `box_type` (VARCHAR) | ชนิดกล่องที่จอง |
| `quantity` (DECIMAL) | จำนวนที่จอง; หน่วยขึ้นกับ `allocation_type` |
| `status` (VARCHAR) | สถานะ reservation เช่น reserved |
| `created_at` (TIMESTAMP) | เวลาสร้างรายการจอง |

### 16. `receiving_records` — ประวัติรับส้มเข้าคลัง

เชื่อมกับ `stock_lots.lot_id`; `payable_id` เชื่อมเจ้าหนี้เมื่อรับส้มจากแหล่งที่ต้องจ่าย

| คอลัมน์ | ความหมาย |
|---|---|
| `receiving_id` (VARCHAR) | รหัสรายการรับเข้า |
| `lot_id` (VARCHAR) | ล็อตที่เกิดจากการรับครั้งนี้ |
| `source` (VARCHAR) | แหล่งรับส้ม |
| `supplier` (VARCHAR) | ชื่อผู้ขาย/สวน ถ้ามี |
| `received_at` (DATE) | วันที่รับเข้า |
| `received_kg` (DECIMAL) | น้ำหนักรับเข้า |
| `basket_count` (INT) | จำนวนตะกร้าที่ติดมากับการรับ |
| `cost_amount` (DECIMAL) | ต้นทุนรวมของการรับเข้า |
| `payable_id` (VARCHAR) | เจ้าหนี้ที่สัมพันธ์กัน ถ้ามี |
| `details` (JSON) | รายละเอียดการรับเข้า/แยกเกรด |
| `created_by` (VARCHAR) | ผู้บันทึก ถ้ามี |
| `created_at` (TIMESTAMP) | เวลาบันทึกข้อมูล |

### 17. `outbound_records` — ประวัติส่งส้ม/ตะกร้าออก

| คอลัมน์ | ความหมาย |
|---|---|
| `outbound_id` (VARCHAR) | รหัสรายการส่งออก |
| `outbound_type` (VARCHAR) | ประเภทการส่งออก |
| `destination` (VARCHAR) | ปลายทาง/ผู้รับ |
| `outbound_date` (DATE) | วันที่ส่งออก |
| `orange_kg` (DECIMAL) | น้ำหนักส้มที่นำออก |
| `basket_count` (INT) | จำนวนตะกร้าที่เกี่ยวข้อง |
| `details` (JSON) | รายละเอียดเบอร์/ล็อต/เหตุผล |
| `created_by` (VARCHAR) | ผู้บันทึก ถ้ามี |
| `created_at` (TIMESTAMP) | เวลาบันทึกข้อมูล |

### 18. `payables` — เจ้าหนี้ AP

เกิดได้จากการรับส้ม/ค่าใช้จ่ายที่ต้องจ่าย; หน้า AR ไม่ได้อยู่ตารางนี้

| คอลัมน์ | ความหมาย |
|---|---|
| `payable_id` (VARCHAR) | รหัสเจ้าหนี้ |
| `payable_type` (VARCHAR) | ประเภทเจ้าหนี้ |
| `supplier` (VARCHAR) | ผู้ขาย/เจ้าหนี้ |
| `description` (VARCHAR) | รายละเอียดหนี้ |
| `amount` (DECIMAL) | จำนวนเงินที่ต้องชำระ |
| `payable_date` (DATE) | วันที่เกิดเจ้าหนี้ |
| `due_date` (DATE) | วันครบกำหนดจ่าย |
| `paid` (TINYINT) | จ่ายแล้วหรือไม่ |
| `paid_at` (DATE) | วันที่จ่าย |
| `created_at` (TIMESTAMP) | เวลาสร้างรายการ |

### 19. `claims` — เคสเคลม

เชื่อมเชิงตรรกะกับ `orders.order_id` และ `customers.customer_id`

| คอลัมน์ | ความหมาย |
|---|---|
| `claim_id` (VARCHAR) | รหัสเคสเคลม |
| `order_id` (VARCHAR) | บิลต้นทางที่ถูกร้องเรียน |
| `customer_id` (VARCHAR) | รหัสลูกค้า |
| `customer_name` (VARCHAR) | ชื่อลูกค้าที่บันทึกกับเคส |
| `issue` (VARCHAR) | ประเภทปัญหา |
| `grade` (VARCHAR) | เบอร์/เกรดส้มที่เกี่ยวข้อง |
| `quantity` (DECIMAL) | ปริมาณสินค้าที่ได้รับผลกระทบ |
| `action` (VARCHAR) | วิธีแก้ที่ร้องขอ/เลือก |
| `amount` (DECIMAL) | มูลค่าที่เกี่ยวข้องกับเคส |
| `note` (TEXT) | หมายเหตุ |
| `status` (VARCHAR) | สถานะเคส เช่น open/resolved/withdrawn |
| `resolution` (VARCHAR) | วิธีแก้ที่สรุปผลแล้ว |
| `resolution_amount` (DECIMAL) | จำนวนเงิน/ยอดที่ใช้แก้เคส |
| `write_off_cost` (DECIMAL) | ต้นทุนส้มเสียที่ตัดทิ้ง |
| `claim_date` (DATE) | วันที่เปิดเคส |
| `resolved_at` (DATE) | วันที่ปิด/แก้เคส |
| `created_at` (TIMESTAMP) | เวลาสร้างระเบียน |

### 20. `refund_history` — ประวัติคืนเงิน

เชื่อมเชิงตรรกะกับบิลและลูกค้า; เป็นประวัติธุรกรรม ไม่ควรลบเพื่อแก้ตัวเลขย้อนหลัง

| คอลัมน์ | ความหมาย |
|---|---|
| `refund_id` (VARCHAR) | รหัสรายการคืนเงิน |
| `order_id` (VARCHAR) | บิลที่เกี่ยวข้อง |
| `customer_id` (VARCHAR) | ลูกค้าที่รับเงินคืน |
| `customer_name` (VARCHAR) | ชื่อลูกค้าที่บันทึกกับรายการ |
| `amount` (DECIMAL) | จำนวนเงินคืน |
| `refund_date` (DATE) | วันที่คืนเงิน |
| `method` (VARCHAR) | วิธีคืนเงิน |
| `created_at` (TIMESTAMP) | เวลาบันทึกประวัติ |

### 21. `transfers` — ประวัติโยกส้มเหลือ

เชื่อม `source_order_id` กับบิลต้นทาง และ `destination_order_id` กับบิลปลายทางถ้าสร้างบิลให้ปลายทาง

| คอลัมน์ | ความหมาย |
|---|---|
| `transfer_id` (VARCHAR) | รหัสรายการโยก |
| `source_order_id` (VARCHAR) | บิลที่เหลือส้มและเป็นต้นทาง |
| `source_customer` (VARCHAR) | ชื่อลูกค้าต้นทาง |
| `destination_type` (VARCHAR) | ชนิดปลายทาง เช่น ลูกค้า/สาขา |
| `destination_order_id` (VARCHAR) | บิลปลายทาง ถ้ามี |
| `destination` (VARCHAR) | ชื่อปลายทาง |
| `orange_kg` (DECIMAL) | น้ำหนักส้มที่โยก |
| `transfer_date` (DATE) | วันที่โยก |
| `created_at` (TIMESTAMP) | เวลาบันทึก |

### 22. `harvest_forecasts` — คาดการณ์รอบเก็บเกี่ยว

มี endpoint Backend; คู่มือระบุว่า UI ปัจจุบันยังไม่มีหน้าจัดการรายการคาดการณ์

| คอลัมน์ | ความหมาย |
|---|---|
| `forecast_id` (VARCHAR) | รหัสคาดการณ์ |
| `expected_date` (DATE) | วันที่คาดว่าจะเก็บ/รับส้ม |
| `estimated_kg` (DECIMAL) | น้ำหนักรวมที่คาดการณ์ |
| `grade_allocations` (JSON) | ปริมาณแยกเบอร์ |
| `source` (VARCHAR) | แหล่ง/สวนที่คาดการณ์ |
| `status` (VARCHAR) | สถานะแผน เช่น planned |
| `received_lot_id` (VARCHAR) | ล็อตที่สร้างจากการรับจริง ถ้ามี |
| `created_by` (VARCHAR) | ผู้สร้างรายการ ถ้ามี |
| `created_at` (TIMESTAMP) | เวลาสร้าง |
| `updated_at` (TIMESTAMP) | เวลาแก้ล่าสุด |

### 23. `audit_logs` — บันทึกตรวจสอบการเปลี่ยนแปลง

อ้างผู้กระทำด้วย `actor_user_id`; เก็บชนิด entity, action และรายละเอียดเพื่อไล่ตรวจย้อนหลัง

| คอลัมน์ | ความหมาย |
|---|---|
| `audit_id` (VARCHAR) | รหัส audit |
| `actor_user_id` (VARCHAR) | ผู้ทำรายการ ถ้าระบุได้ |
| `action` (VARCHAR) | ชื่อกิจกรรม/การเปลี่ยนแปลง |
| `entity_type` (VARCHAR) | ประเภทข้อมูลที่ถูกเปลี่ยน |
| `entity_id` (VARCHAR) | รหัสข้อมูลที่เกี่ยวข้อง |
| `details` (JSON) | รายละเอียดการเปลี่ยนแปลง |
| `created_at` (TIMESTAMP) | เวลาที่บันทึก audit |

### 24. `system_settings` — ค่าตั้งค่าที่เก็บในฐานข้อมูล

| คอลัมน์ | ความหมาย |
|---|---|
| `setting_key` (VARCHAR) | ชื่อ key ของค่าตั้ง; Primary Key |
| `setting_value` (JSON) | ค่าตั้งในรูป JSON |
| `updated_by` (VARCHAR) | ผู้แก้ค่าตั้ง ถ้ามี |
| `updated_at` (TIMESTAMP) | เวลาแก้ค่าตั้งล่าสุด |

### 25. `farm_state` — ERP snapshot

Backend เก็บ state ที่ map จากแอปเพื่อการทำงาน ERP และปรับพร้อม projection ใน transaction

| คอลัมน์ | ความหมาย |
|---|---|
| `state_id` (VARCHAR) | รหัส snapshot; แอปใช้ค่า `main` |
| `revision` (BIGINT) | เวอร์ชัน snapshot สำหรับตรวจความใหม่ |
| `state_json` (JSON) | ERP state ที่ serialize ไว้ |
| `updated_by` (VARCHAR) | user ID ผู้บันทึก |
| `updated_at` (TIMESTAMP) | เวลาเขียน snapshot ล่าสุด |

### 26. `customer_app_state` — snapshot ต้นทางของหน้าเว็บ

`GET/PUT /api/customer-state` อ่าน/เขียนแถวหลัก; ใช้ `revision` และ row lock ป้องกันการเขียนทับข้อมูลที่ใหม่กว่า

| คอลัมน์ | ความหมาย |
|---|---|
| `state_id` (VARCHAR) | รหัส snapshot; ปกติเป็น `main` |
| `revision` (BIGINT) | เลขเวอร์ชัน; PUT ต้องส่งเลขล่าสุด |
| `state_json` (JSON) | ข้อมูล state ของหน้า HTML เช่น บิล/ลูกค้า/สินค้า/สต็อก/การตั้งค่า |
| `updated_by` (VARCHAR) | user ID ผู้บันทึก |
| `updated_at` (TIMESTAMP) | เวลาแก้ snapshot ล่าสุด |

### 27. `schema_migrations` — ประวัติ migration

Migration runner สร้างตารางนี้; ใช้ป้องกันไม่ให้ apply ไฟล์ migration เดิมซ้ำ

| คอลัมน์ | ความหมาย |
|---|---|
| `version` (VARCHAR) | ชื่อไฟล์ migration ที่ apply แล้ว เช่น `005_order_creator_username.sql` |
| `applied_at` (TIMESTAMP) | เวลาที่ migration ถูก apply |

## คำถามที่พบบ่อยเกี่ยวกับการเชื่อมข้อมูล

**จะดูชื่อคนสร้างบิลที่ไหน?**

ดู `orders.created_by_username` เป็น username เช่น `warawut`; UI ใช้ `users.display_name` เพื่อแสดงชื่ออ่านง่ายในช่องผู้รับบิล

**สถานะคิวอยู่ที่ไหน?**

ดู `orders.status`; `pending`/`packing` คือกำลังจัด, `ready` คือจัดเสร็จรอส่ง, `shipped`/`completed` คือจัดส่งแล้ว. รายการสินค้าอยู่ใน `order_items`; `orders.items` เป็นสำเนา JSON.

**AR อยู่ตารางไหน?**

ไม่มีตาราง AR แยก; ตรวจ `orders.payment_method`, `payment_status`, `deposit`, `remaining_due`, `due_date`. รายรับจริงสรุปตามกฎ cash-basis ไม่ใช่ยอดบิลที่ยังไม่เก็บเงิน

**ยอดส้มรวมกับล็อตสัมพันธ์กันอย่างไร?**

`stock_lots` เก็บล็อตและยอดรายล็อต/รายเบอร์, `orange_kg_stock` เก็บยอดรวมแยกเบอร์, `stock_reservations` บอกว่าบิลใช้ส้มจากล็อตใด. การแก้เพียงตารางเดียวด้วย SQL อาจทำให้ยอดไม่ตรง

**ดู revision และผู้บันทึกอย่างไร?**

ดู `revision`, `updated_by`, `updated_at` ใน `customer_app_state` และ `farm_state`; อย่า export `state_json` ทั้งก้อนหรือ hash/token จาก users/sessions ไปในเอกสารสาธารณะ
