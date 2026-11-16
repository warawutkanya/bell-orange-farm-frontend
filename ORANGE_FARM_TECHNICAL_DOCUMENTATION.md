# Orange Farm — เอกสารสถาปัตยกรรมและคู่มือทางเทคนิค

เอกสารนี้อธิบาย Orange Farm จากโค้ดและการตั้งค่าที่อยู่ใน repository จริง ไม่ใช่เพียงรายการชื่อเทคโนโลยี โดยเชื่อมว่าแต่ละส่วนรับผิดชอบอะไร ส่งข้อมูลให้กันอย่างไร และมีข้อจำกัดอะไรบ้าง

> **ขอบเขตการตรวจสอบ:** ตรวจไฟล์ที่ Git ติดตาม, source code, package manifests/lockfiles, ตัวอย่าง environment, schema และ README โดยไม่เปิดอ่านไฟล์ `.env` จริงหรือเผยค่า credentials การตรวจสอบ dependency ใช้ `npm ls --depth=0` ณ เวลาจัดทำเอกสาร

## สารบัญ

1. [ภาพรวมและหลักฐานจากโปรเจกต์](#part-1)
2. [Technology Stack](#part-2)
3. [ภาพรวมสถาปัตยกรรมระบบ](#part-3)
4. [สถาปัตยกรรม Frontend](#part-4)
5. [สถาปัตยกรรม Backend](#part-5)
6. [สถาปัตยกรรม Database](#part-6)
7. [Deployment Pipeline](#part-7)
8. [Tools & Services Dictionary](#part-8)
9. [Security และ Best Practices](#part-9)
10. [Roadmap การเรียนรู้](#part-10)
11. [คำศัพท์สำคัญ](#glossary)

<a id="part-1"></a>
## 1. ภาพรวมและหลักฐานจากโปรเจกต์

Orange Farm เป็นเว็บแอปสำหรับดูและจัดการรายการส้ม:

- **Frontend:** React ทำงานใน Browser และสร้างด้วย Vite
- **Backend:** Node.js + Express เปิด REST API และ WebSocket บน HTTP server เดียวกัน
- **Database:** TiDB Cloud ซึ่งรองรับ MySQL protocol; Backend เชื่อมด้วย `mysql2`
- **การ Deploy:** README กำหนดแนวทางให้ Vercel ให้บริการ Frontend และ Render ให้บริการ Backend

### โครงสร้างไฟล์ที่เกี่ยวข้อง

| ไฟล์/โฟลเดอร์ | หน้าที่ |
|---|---|
| [`src/main.jsx`](src/main.jsx) | จุดเริ่ม React สร้าง root และครอบแอปด้วย `BrowserRouter` |
| [`src/App.jsx`](src/App.jsx) | Routes, state รายการส้ม, Fetch API, WebSocket และจัดการ loading/error |
| [`src/pages/Dashboard.jsx`](src/pages/Dashboard.jsx) | แสดงจำนวนและรายการส้มจาก props |
| [`src/pages/Admin.jsx`](src/pages/Admin.jsx) | ฟอร์มและปุ่ม CRUD; ส่งคำสั่งกลับไปยัง `App` ผ่าน props |
| [`src/components/`](src/components/) | Header และ Sidebar ที่ใช้ร่วมกัน |
| [`src/App.css`](src/App.css), [`src/index.css`](src/index.css) | รูปแบบหน้าเว็บ, responsive layout และ CSS variables |
| [`vite.config.js`](vite.config.js) | Vite React plugin และ proxy `/api` กับ WebSocket สำหรับพัฒนา |
| [`backend/src/server.js`](backend/src/server.js) | Express app, CORS, HTTP server, WebSocket upgrade และเริ่มรับการเชื่อมต่อ |
| [`backend/src/routes/orangeRoutes.js`](backend/src/routes/orangeRoutes.js) | ผูก HTTP methods กับ controller |
| [`backend/src/controllers/orangeController.js`](backend/src/controllers/orangeController.js) | ตรวจสอบ input, ทำ SQL, ส่ง HTTP response และแจ้งการเปลี่ยนแปลง |
| [`backend/src/config/database.js`](backend/src/config/database.js) | อ่าน environment variables และสร้าง connection pool |
| [`backend/src/events/orangeEvents.js`](backend/src/events/orangeEvents.js) | Node.js `EventEmitter` ภายใน process สำหรับส่งสัญญาณการเปลี่ยนข้อมูล |
| [`backend/sql/schema.sql`](backend/sql/schema.sql) | สร้าง logical database `orange_farm` และตาราง `oranges` |
| [`package.json`](package.json), [`backend/package.json`](backend/package.json) | คำสั่งและ dependencies ของแต่ละส่วน |
| [`package-lock.json`](package-lock.json), [`backend/package-lock.json`](backend/package-lock.json) | ล็อกเวอร์ชัน dependency ที่ติดตั้งได้ซ้ำ |
| [`.env.example`](.env.example), [`backend/.env.example`](backend/.env.example) | ตัวอย่างค่าตั้งต้น ไม่มีรหัสผ่านจริง |
| [`.gitignore`](.gitignore), [`backend/.gitignore`](backend/.gitignore) | กันไฟล์ environment และไฟล์ build/dependency จาก Git |
| [`README.md`](README.md) | วิธีรันและแนวทางตั้งค่า Deploy |

ไม่พบ `vercel.json`, `render.yaml` หรือ GitHub Actions workflow ในไฟล์ที่ Git ติดตาม ดังนั้นค่าของ Provider ส่วนหนึ่งอยู่ใน Dashboard ของ Vercel/Render ไม่ได้เก็บไว้ใน repository

### Dependencies ที่ตรวจพบ

ผล `npm ls --depth=0` แสดง direct dependencies ที่ติดตั้งอยู่ใน workspace:

| ส่วน | Package | เวอร์ชันที่ติดตั้ง | ประเภท/หน้าที่ |
|---|---|---:|---|
| Frontend | `react` | 19.3.1 | UI library |
| Frontend | `react-dom` | 19.3.1 | Render React ลง DOM |
| Frontend | `react-router-dom` | 7.18.5 | Client-side routing |
| Frontend | `vite` | 8.3.8 | Dev server และ Build |
| Frontend | `@vitejs/plugin-react` | 6.3.0 | เชื่อม React กับ Vite |
| Frontend | `eslint` | 10.15.0 | Linter |
| Frontend | `@eslint/js` | 10.0.1 | ESLint core config |
| Frontend | `eslint-plugin-react-hooks` | 7.1.1 | กฎ lint สำหรับ React Hooks |
| Frontend | `eslint-plugin-react-refresh` | 0.5.8 | กฎ lint สำหรับ React Fast Refresh |
| Frontend | `globals` | 17.14.0 | รายการ global names สำหรับ ESLint |
| Frontend | `@types/react` | 19.3.0 | Type declarations; source ปัจจุบันเป็น JavaScript |
| Frontend | `@types/react-dom` | 19.3.0 | Type declarations; source ปัจจุบันเป็น JavaScript |
| Backend | `express` | 5.3.0 | HTTP framework |
| Backend | `mysql2` | 3.24.6 | MySQL-compatible database driver |
| Backend | `ws` | 8.23.0 | WebSocket server |

เลขเวอร์ชันด้านบนคือเวอร์ชันที่ติดตั้งใน workspace ขณะตรวจ; `package.json` กำหนดช่วงเวอร์ชัน และ lockfile บันทึกผลการ resolve ที่แน่นอน คำสั่งหลักฝั่ง Frontend คือ `npm run dev`, `npm run build`, `npm run lint`, `npm run preview`; ฝั่ง Backend คือ `npm start` และ `npm run dev` โดย Backend ไม่มี test runner ระบุใน `backend/package.json`

<a id="part-2"></a>
## 2. Technology Stack

### 2.1 Frontend

| เทคโนโลยี | ประเภท | หน้าที่ใน Orange Farm |
|---|---|---|
| HTML | ภาษา Markup | [`index.html`](index.html) มี document shell, metadata และ `<div id="root">` ให้ React วาดหน้า |
| CSS | ภาษา Style | `index.css` กำหนดค่าพื้นฐาน/สี ส่วน `App.css` จัด layout, component และ responsive breakpoint |
| JavaScript (ES Modules) | ภาษาโปรแกรม | เขียน React components และตรรกะเรียก API ในไฟล์ `.jsx` |
| React | UI library | สร้าง UI จาก components และ render ใหม่เมื่อ state เปลี่ยน |
| React Router | Library สำหรับ Client-side routing | `BrowserRouter` และ routes `/` กับ `/admin` ทำให้เปลี่ยนหน้าภายใน Browser โดยไม่โหลดเอกสารใหม่ |
| Vite | Dev server และ Build tool | เปิดเว็บระหว่างพัฒนา และแปลง source เป็นไฟล์ static ใน `dist` เมื่อ `npm run build` |
| Fetch API | Web Platform API | `fetch()` ส่ง HTTP request ไป Backend โดยไม่ต้องติดตั้ง HTTP client เพิ่ม |
| Browser WebSocket API | Web Platform API | Frontend เปิด connection ไป Backend เพื่อรับสัญญาณว่ารายการส้มเปลี่ยน |
| npm | Package manager / script runner | ติดตั้ง dependency และเรียก scripts ใน `package.json` |

React Router เปลี่ยน route ใน Browser แต่ข้อมูลส้มไม่ได้ถูกเก็บใน Router: `App.jsx` ถือ state กลางแล้วส่ง `oranges` และ callback ให้หน้า Dashboard/Admin ผ่าน props

### 2.2 Backend

| เทคโนโลยี | ประเภท | หน้าที่ใน Orange Farm |
|---|---|---|
| Node.js | JavaScript runtime | รัน Backend นอก Browser; มี built-in modules เช่น `node:http`, `node:events`, `node:process` |
| Express.js | Web framework | รับ HTTP request, ใช้ middleware, ส่ง request ไป routes และ error handler |
| JavaScript (ES Modules) | ภาษาโปรแกรม | เขียน server, routes, controllers และ database configuration |
| REST API | รูปแบบออกแบบ API ผ่าน HTTP | `/api/oranges` ใช้ GET/POST/PUT/DELETE กับข้อมูลรายการส้ม |
| `mysql2` | Database driver/library | ส่ง SQL ผ่าน MySQL-compatible protocol และจัดการ connection pool; ใช้ promise API |
| `ws` | WebSocket library | สร้าง WebSocket server ร่วมกับ HTTP server เพื่อกระจาย event หลัง CRUD สำเร็จ |
| Environment Variables | กลไก configuration | ส่งค่า PORT, DB connection, SSL และ CORS origins โดยแยกจาก source code |
| CORS | กลไก Browser security policy | Express อนุญาตเฉพาะ Origin ใน allowlist ให้ Browser เรียก API ข้ามโดเมนได้; ไม่ใช่ระบบ Login |

### 2.3 Database และความสัมพันธ์กับ MySQL

**TiDB Cloud ไม่ใช่ MySQL Server โดยตรง** แต่เป็นบริการฐานข้อมูล TiDB ที่ให้ความเข้ากันได้กับ MySQL protocol และ syntax หลายส่วน ทำให้แอปสามารถใช้ MySQL-compatible client เช่น `mysql2` เชื่อมต่อได้ ความเข้ากันได้ไม่ได้หมายความว่าระบบทั้งสองเป็นผลิตภัณฑ์เดียวกันหรือมีพฤติกรรมเหมือนกันทุกกรณี

ในโปรเจกต์:

1. `mysql2` รับค่าการเชื่อมต่อจาก `process.env`
2. `pool.execute(sql, values)` ส่ง SQL และค่าพารามิเตอร์ไป TiDB Cloud
3. TiDB ประมวลผลกับ logical database `orange_farm` และ table `oranges`
4. ผลลัพธ์ SQL กลับไปยัง Controller แล้ว Controller แปลงเป็น HTTP response

`SQL` (Structured Query Language) คือภาษาที่ใช้สั่งอ่าน/เพิ่ม/แก้ไข/ลบข้อมูลและกำหนด schema ตาราง ส่วน `Connection Pool` คือกลุ่ม connection ที่นำกลับมาใช้ซ้ำแทนการเปิด connection ใหม่ทุก request ใน config นี้กำหนด `connectionLimit: 10`, `waitForConnections: true`

### 2.4 Hosting & Deployment

| บริการ | บทบาท |
|---|---|
| Git | เก็บประวัติการเปลี่ยนแปลงในเครื่อง เช่น commit |
| GitHub | เก็บ remote repository `warawutkanya/bell-orange-farm-frontend` และเป็นจุดที่ Hosting providers ดึง source ไป Deploy |
| Vercel | ให้บริการ Frontend ที่ Build แล้วผ่าน HTTPS |
| Render | รัน Node.js/Express Backend เป็น Web Service และกำหนด `PORT` กับ environment variables |
| TiDB Cloud | ให้บริการ Database; ไม่ได้ทำหน้าที่ Build หรือ Host React |
| Environment Variables | กำหนด URL, CORS และ connection settings แยกตาม environment โดยไม่ใส่ credentials ใน Git |
| HTTPS / WSS | HTTPS ปกป้อง HTTP ระหว่าง Browser กับ Hosting; WSS คือ WebSocket ที่ทำงานบน TLS |
| Domain / URL | URL ของ Frontend คือ `https://bell-orange-farm-frontend.vercel.app`; URL ของ Backend คือ `https://bell-orange-farm-frontend.onrender.com` |

แนวทางใน README ตั้ง Render root directory เป็น `backend`, build command `npm ci`, start command `npm start`; Vercel รับ Frontend จาก repository root และต้องตั้ง `VITE_API_BASE_URL` ก่อน Build ส่วนค่า build/root directory จริงของ Vercel และ branch trigger อยู่ใน Provider Dashboard ไม่ได้บันทึกเป็น config file ใน repo

### 2.5 Development Tools ที่ตรวจสอบได้

- Workspace นี้แก้ไขผ่าน VS Code/Copilot SDK และใช้ PowerShell/npm/Node.js ตรวจ source และรันคำสั่ง งานเหล่านี้เป็นเครื่องมือพัฒนา **ไม่ใช่ส่วนประกอบ Runtime ของเว็บไซต์**
- Git/GitHub ใช้ version control และส่ง source ขึ้น remote
- Browser คือ Runtime ที่รัน React; Browser DevTools เป็นตัวเลือกสำหรับดู Network, Console และ WebSocket แต่ไม่ใช่ dependency ของแอป
- ไม่พบ Postman หรือ Thunder Client ใน dependency หรือไฟล์ config ของ repository จึงยืนยันไม่ได้ว่าติดตั้ง/ใช้จริง อาจใช้ `curl` หรือเครื่องมือ API อื่นได้ แต่ไม่ใช่ข้อกำหนดของระบบ

<a id="part-3"></a>
## 3. ภาพรวมสถาปัตยกรรมระบบ

```mermaid
flowchart LR
  U[ผู้ใช้] --> B[Browser]
  B -->|HTTPS: ขอหน้าเว็บและ assets| V[Vercel]
  V -->|HTML, JavaScript, CSS| B
  B --> R[React Frontend]
  R --> F[Fetch API]
  F -->|HTTPS REST: GET / POST / PUT / DELETE| H[Render Web Service]
  H --> N[Node.js HTTP Server]
  N --> E[Express]
  E --> RT[orangeRoutes]
  RT --> C[orangeController]
  C --> P[mysql2 Connection Pool]
  P -->|MySQL-compatible protocol; TLS ตาม DB_SSL| T[TiDB Cloud]
  T --> D[(Logical database: orange_farm)]
  D --> TB[(Table: oranges)]

  TB -->|ผล SQL| P
  P --> C
  C --> E
  E -->|HTTP status และ JSON; DELETE ใช้ 204 ไม่มี body| F
  F -->|ผล API| R
  R -->|render รายการ| B

  C -. หลังเขียนข้อมูลสำเร็จ .-> EV[orangeEvents]
  EV -. event oranges:changed .-> WS[WebSocket Server บน Render]
  WS -. WSS push event .-> R
  R -. event ทำให้ Fetch GET รายการใหม่ .-> F
```

REST response และ WebSocket มีหน้าที่ต่างกัน: REST ส่งผลลัพธ์ของคำสั่งปัจจุบัน ส่วน WebSocket ส่งเพียงสัญญาณ `oranges:changed` ให้ทุก client โหลดรายการล่าสุดด้วย GET ใหม่ ข้อมูลจริงยังอยู่ใน TiDB ไม่ได้ส่งหรือเก็บเป็นฐานข้อมูลใน WebSocket

<a id="part-4"></a>
## 4. สถาปัตยกรรม Frontend

### ไฟล์และการแบ่งหน้าที่

- [`src/main.jsx`](src/main.jsx) สร้าง React root และเปิด `BrowserRouter`
- [`src/App.jsx`](src/App.jsx) เป็นศูนย์กลางของ routes, state, GET, CRUD และ WebSocket
- [`src/pages/Dashboard.jsx`](src/pages/Dashboard.jsx) รับ array `oranges` แล้วแสดงจำนวนและชื่อ; ถ้า array ว่างจะแสดง Empty State
- [`src/pages/Admin.jsx`](src/pages/Admin.jsx) ตรวจ input เบื้องต้นและเรียก `onAdd`, `onEdit`, `onDelete` ที่รับจาก `App`
- `Header.jsx` และ `Sidebar.jsx` เป็น layout/navigation; CSS อยู่ใน `src/index.css` และ `src/App.css`
- ไม่มี Redux หรือ state-management library อื่น; ใช้ React `useState` ใน `App` และส่ง props ไป child components

### URL และการเรียก API

`App.jsx` อ่าน `import.meta.env.VITE_API_BASE_URL`, ตัด slash ท้าย URL แล้วประกอบ `${base}/api/oranges` หากพัฒนาในเครื่องและไม่ได้ตั้ง base URL จะใช้ `/api/oranges`; Vite proxy ส่งต่อไป `http://127.0.0.1:3000` และ proxy เปิด `ws: true` ด้วย

ใน Production ค่า `VITE_API_BASE_URL` ถูกนำไปประกอบทั้ง HTTP API URL และ WebSocket URL (`https` → `wss`) ตัวแปรที่ขึ้นต้น `VITE_` จะถูกฝังใน bundle ตอน Build จึงใช้ได้เฉพาะค่าที่เปิดเผยได้ เช่น URL สาธารณะ ห้ามใช้กับ Password หรือ key ลับ

`requestOranges()` ใช้ Fetch API, log method/URL ใน Console, ตรวจ `response.ok` และ `Content-Type` ก่อน Parse JSON, จัดการ network/JSON errors และไม่ Parse body เมื่อได้ HTTP 204

### ลำดับการทำงาน

1. **เปิด Dashboard:** `main.jsx` mount React; `App` render routes และ `useEffect` เรียก GET `/api/oranges` พร้อมเปิด WebSocket
2. **โหลดข้อมูล:** JSON array ที่ได้จะถูกเก็บใน `App` state แล้วส่งให้ Dashboard และ Admin
3. **เพิ่มข้อมูล:** Admin เรียก `onAdd`; App ส่ง POST JSON `{name}`; เมื่อสำเร็จ App เพิ่มรายการใน state ทันทีและ Backend broadcast event ให้ client อื่น
4. **แก้ไข:** PUT `/:id` ส่ง `{name}`; เมื่อสำเร็จ App แทน record ใน state และ client อื่นได้รับ event
5. **ลบ:** DELETE `/:id`; เมื่อได้ 204 App ลบรายการจาก state และ client อื่นได้รับ event
6. **รับ event ข้าม Browser/อุปกรณ์:** Client โหลด GET ใหม่ ทำให้ข้อมูลมาจาก Backend/Database ไม่พึ่ง local state ของอีกเครื่อง
7. **Refresh:** React state ในหน่วยความจำเริ่มต้นใหม่ แต่ effect เรียก GET จาก Database จึงได้ข้อมูลที่บันทึกถาวรกลับมา ไม่มีการใช้ `localStorage` เป็นฐานข้อมูล

เมื่อโหลดครั้งแรกไม่สำเร็จ UI แสดง error; หากเคยโหลดสำเร็จแล้วแต่การ refresh จาก event ล้มเหลว ระบบคงข้อมูลเดิมและ log error ใน Console แทนการแทนที่หน้าด้วย error screen WebSocket reconnect ด้วย delay เพิ่มจาก 1 วินาที สูงสุด 30 วินาที และ GET ใหม่เมื่อเชื่อมต่อสำเร็จ

### Frontend Flowchart

```mermaid
flowchart TD
  A[เปิดเว็บ] --> M[main.jsx: React + BrowserRouter]
  M --> AP[App.jsx]
  AP --> GET[Fetch GET /api/oranges]
  GET --> API[Express API]
  API --> DB[(TiDB: oranges)]
  DB --> JSON[JSON array]
  JSON --> S[เก็บใน React state: oranges]
  S --> D[Dashboard แสดงรายการ/จำนวน]
  S --> AD[Admin รับรายการผ่าน props]

  AD -->|Add / Edit / Delete| MUT[App ส่ง POST / PUT / DELETE]
  MUT --> API
  API -->|ผล CRUD| S
  API -. oranges:changed .-> WS[WebSocket event]
  WS --> REF[ทุก client เรียก GET ใหม่]
  REF --> GET
  D -->|Refresh browser| M
```

<a id="part-5"></a>
## 5. สถาปัตยกรรม Backend

### ไฟล์สำคัญ

| ไฟล์ | หน้าที่ |
|---|---|
| [`backend/src/server.js`](backend/src/server.js) | สร้าง Express app และ Node HTTP server, อ่าน `PORT`, ตรวจ CORS, ติดตั้ง JSON parser, routes, 404/error handlers และ WebSocket server |
| [`backend/src/config/database.js`](backend/src/config/database.js) | ตรวจ required env vars และสร้าง `mysql2/promise` pool |
| [`backend/src/routes/orangeRoutes.js`](backend/src/routes/orangeRoutes.js) | `GET /`, `POST /`, `PUT /:id`, `DELETE /:id` ใต้ prefix `/api/oranges` |
| [`backend/src/controllers/orangeController.js`](backend/src/controllers/orangeController.js) | ตรวจ ID/name, สั่ง SQL, ส่ง status/body และ emit event เมื่อข้อมูลเปลี่ยน |
| [`backend/src/events/orangeEvents.js`](backend/src/events/orangeEvents.js) | EventEmitter สำหรับเชื่อม Controller กับ WebSocket ภายใน process |
| [`backend/sql/schema.sql`](backend/sql/schema.sql) | DDL สำหรับ database และ table; ไม่ได้ถูกรันอัตโนมัติจาก Controller |
| [`backend/package.json`](backend/package.json) | `npm start` เรียก `node src/server.js`; `npm run dev` ใช้ Node watch และอ่าน local `.env` |

ตอนเริ่มโปรแกรม `server.js` ตรวจ `PORT`, ขอ connection จาก pool เพื่อยืนยันว่า Database ติดต่อได้ แล้วจึงเริ่ม listen; หากเชื่อมต่อไม่ได้จะ log error, ปิด pool และจบ process ด้วย exit code ที่ไม่สำเร็จ ปัจจุบันไม่มี health-check route แยกต่างหาก

### Request Lifecycle

1. Node HTTP server รับ request; สำหรับ WebSocket จะตรวจ `upgrade`, path `/api/oranges/events` และ Origin ใน allowlist ก่อน upgrade
2. HTTP request ผ่าน CORS middleware; ถ้ามี Origin ที่ไม่อนุญาตจะได้ 403; preflight OPTIONS ตอบ 204
3. `express.json({limit: '10kb'})` Parse JSON body
4. Express ส่ง `/api/oranges` ไป Router; Router เลือก Controller ตาม HTTP method
5. Controller ตรวจ ID/name และเรียก `pool.execute(sql, values)` พร้อม placeholders
6. Controller แปลงผล SQL เป็น HTTP response; หลัง POST/PUT/DELETE สำเร็จจะ emit `changed`
7. EventEmitter ทำให้ server ส่ง JSON event `{ "type": "oranges:changed" }` ไป WebSocket clients ที่เชื่อมอยู่
8. Error ที่ส่งผ่าน `next(error)` ไป error middleware ซึ่ง log รายละเอียดฝั่ง server และส่งข้อความทั่วไปให้ client

Backend ใช้ HTTP server เดียวกันกับ WebSocket Server จาก `ws`; มี ping/pong ทุก 30 วินาทีเพื่อตรวจ connection และจำกัด payload WebSocket เป็น 1 KiB โดย event ปัจจุบันเป็นการส่งทางเดียวจาก server ไป clients

### API และ Status Codes ที่ใช้งาน

Base path: `/api/oranges`

| Method / Path | งาน | SQL/ผลลัพธ์ | Status สำเร็จ |
|---|---|---|---|
| `GET /api/oranges` | อ่านรายการทั้งหมด | `SELECT id, name FROM oranges ORDER BY id`; คืน array | 200 |
| `POST /api/oranges` | เพิ่มชื่อ | `INSERT INTO oranges (name) VALUES (?)`; คืน `{id, name}` | 201 |
| `PUT /api/oranges/:id` | แก้ชื่อ | `UPDATE oranges SET name = ? WHERE id = ?`; คืน `{id, name}` | 200 |
| `DELETE /api/oranges/:id` | ลบ record | `DELETE FROM oranges WHERE id = ?`; ไม่มี response body | 204 |

| Status | กรณีในระบบ |
|---|---|
| 200 | GET และ PUT สำเร็จ |
| 201 | POST สร้าง record สำเร็จ |
| 204 | DELETE สำเร็จโดยไม่มี body; ใช้กับ preflight OPTIONS ด้วย |
| 400 | ID ไม่ใช่จำนวนเต็มบวก, ชื่อว่าง/ไม่ใช่ string/ยาวเกิน 100 ตัวอักษร หรือ JSON ไม่ถูกต้อง |
| 403 | Origin ที่ส่งมากับ HTTP/WebSocket ไม่อยู่ใน allowlist |
| 404 | ไม่พบ route หรือ ID ของ record |
| 409 | ชื่อซ้ำตาม unique key ในฐานข้อมูล |
| 500 | ข้อผิดพลาดภายใน เช่น database error ที่ไม่ถูกจัดประเภทเป็นกรณีอื่น |

Controller จัดการกรณี `UPDATE` ที่ `affectedRows` เป็นศูนย์โดย query หา ID เพิ่ม เพื่อแยกว่า record ไม่มีจริง (404) หรือส่งชื่อเดิมซ้ำ (ยังตอบสำเร็จ)

### Backend Flowchart

```mermaid
flowchart TD
  RQ[HTTP Request] --> CORS{Origin อยู่ใน allowlist?}
  CORS -->|ไม่| E403[403 Origin not allowed]
  CORS -->|ใช่/ไม่มี Origin| BODY[JSON parser สูงสุด 10 KiB]
  BODY --> ROUTE[Express: /api/oranges]
  ROUTE --> METHOD{HTTP Method}
  METHOD -->|GET| GETC[getOranges]
  METHOD -->|POST| POSTC[createOrange]
  METHOD -->|PUT| PUTC[updateOrange]
  METHOD -->|DELETE| DELC[deleteOrange]
  GETC --> SQL[mysql2 pool.execute]
  POSTC --> VAL{ตรวจชื่อ}
  PUTC --> VALID{ตรวจ ID และชื่อ}
  DELC --> ID[ตรวจ ID]
  VAL --> SQL
  VALID --> SQL
  ID --> SQL
  SQL --> DB[(TiDB Cloud)]
  DB --> OK{SQL สำเร็จ?}
  OK -->|อ่านสำเร็จ| R200[200 + JSON]
  OK -->|เพิ่มสำเร็จ| R201[201 + JSON]
  OK -->|แก้สำเร็จ| R200
  OK -->|ลบสำเร็จ| R204[204 ไม่มี body]
  OK -->|ชื่อซ้ำ| R409[409]
  OK -->|ID ไม่มี| R404[404]
  OK -->|database/ระบบผิดพลาด| R500[500]
  POSTC -. emit changed หลัง insert .-> WS[WebSocket broadcast]
  PUTC -. emit changed หลัง update .-> WS
  DELC -. emit changed หลัง delete .-> WS
```

<a id="part-6"></a>
## 6. สถาปัตยกรรม Database

### คำศัพท์และบทบาท

- **TiDB Cloud:** บริการฐานข้อมูลแบบ managed ที่รองรับ MySQL protocol; เป็นบริการที่โปรเจกต์เชื่อมต่อ ไม่ใช่ชื่อเรียกของ MySQL Server
- **MySQL:** ระบบจัดการฐานข้อมูลเชิงสัมพันธ์อีกผลิตภัณฑ์หนึ่ง มี protocol/client ecosystem ที่ TiDB รองรับเพื่อความเข้ากันได้
- **mysql2:** Node.js driver ที่ใช้สร้าง connection, ส่ง parameterized SQL และรับผลลัพธ์ ไม่ใช่ตัวฐานข้อมูล
- **SQL:** ภาษาสั่งอ่าน/เขียน/กำหนดโครงสร้างข้อมูล
- **Database Schema:** กฎ/โครงสร้างของ database เช่น table, columns, data types, key และ constraints
- **Table:** โครงสร้างข้อมูลแบบแถวและคอลัมน์; table ในโปรเจกต์ชื่อ `oranges`
- **Primary Key:** คอลัมน์ที่ระบุแต่ละแถวไม่ซ้ำ ในที่นี้คือ `id`
- **AUTO_INCREMENT:** ให้ database สร้างค่า `id` ถัดไปเมื่อตอน INSERT โดยไม่ต้องให้ Frontend เลือกเอง
- **Connection Pool:** คลัง connection ที่ใช้ซ้ำ ลด overhead จากการเปิด/ปิดการเชื่อมต่อทุกคำสั่ง

### Schema จริง

ไฟล์ [`backend/sql/schema.sql`](backend/sql/schema.sql) กำหนด:

```sql
CREATE DATABASE IF NOT EXISTS orange_farm
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS oranges (
  id INT NOT NULL AUTO_INCREMENT,
  name VARCHAR(100) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_oranges_name (name)
);
```

| Column/constraint | ความหมาย |
|---|---|
| `id INT NOT NULL AUTO_INCREMENT` | เลข ID จำนวนเต็ม; ห้ามเป็น NULL และให้ DB เพิ่มค่าอัตโนมัติ |
| `PRIMARY KEY (id)` | ระบุแถวได้แน่นอนและไม่ซ้ำ |
| `name VARCHAR(100) NOT NULL` | ชื่อส้มเป็นข้อความไม่เกิน 100 ตัวอักษรและต้องมีค่า |
| `UNIQUE KEY uq_oranges_name (name)` | ป้องกันชื่อซ้ำในฐานข้อมูล; Backend แปลง duplicate-key error เป็น HTTP 409 |
| `utf8mb4` | รองรับข้อความ Unicode รวมถึงอักขระหลาย byte |

### ตัวอย่าง SQL จาก Controller

```sql
SELECT id, name FROM oranges ORDER BY id;
INSERT INTO oranges (name) VALUES (?);
UPDATE oranges SET name = ? WHERE id = ?;
DELETE FROM oranges WHERE id = ?;
```

เครื่องหมาย `?` เป็น placeholder ที่ `mysql2` ผูกค่าจริงแยกจาก SQL statement ตัวอย่างเช่นชื่อที่ผู้ใช้กรอกถูกส่งเป็น parameter ไม่ได้นำไปต่อเป็น SQL string โดยตรง จึงลดความเสี่ยง SQL Injection

### Database Flowchart

```mermaid
flowchart LR
  CTRL[orangeController] -->|SQL + parameters| DRIVER[mysql2/promise]
  DRIVER --> POOL[Connection Pool: สูงสุด 10 connections]
  POOL -->|MySQL-compatible protocol; SSL เมื่อ DB_SSL=true| CLOUD[TiDB Cloud]
  CLOUD --> LOGICAL[(Database: orange_farm)]
  LOGICAL --> TABLE[(Table: oranges)]
  TABLE -->|rows / affectedRows / insertId| POOL
  POOL --> DRIVER
  DRIVER --> CTRL
  CTRL -->|JSON หรือ 204| CLIENT[Frontend]
```

Schema file ใช้ตั้งโครงสร้างเริ่มต้น และไม่เห็น migration framework ใน dependencies; การเปลี่ยน schema ในอนาคตจึงต้องวางแผน SQL migration/backup และ Deploy ให้ตรงกันเอง

<a id="part-7"></a>
## 7. Deployment Pipeline

### ความหมายของ Git และการ Deploy

| คำ | ความหมาย |
|---|---|
| Git | Version control ที่เก็บประวัติ source ใน local repository |
| Commit | snapshot ของชุดการเปลี่ยนแปลงในประวัติ Git |
| Push | ส่ง commit จากเครื่องขึ้น remote repository เช่น GitHub |
| Pull | รับ commit จาก remote ลงเครื่อง; ไม่ได้ Deploy เว็บไซต์ด้วยตัวเอง |
| GitHub | บริการเก็บและแบ่งปัน Git repository; ในโปรเจกต์เป็นต้นทางให้ Hosting ดึง code |
| Build | แปลง source/dependencies ให้เป็น output ที่นำไปรันหรือให้บริการได้; Vite สร้าง Frontend ลง `dist` |
| Deploy | นำ Build/Backend code และ configuration ขึ้น Hosting ให้เข้าถึงผ่าน URL |
| Auto Deployment | Hosting ตรวจพบ push ไปยัง branch ที่ตั้งค่าไว้ แล้ว Build/Deploy อัตโนมัติ; branch/settings จริงจัดการใน Provider Dashboard |

### Pipeline ของ Orange Farm

```mermaid
flowchart LR
  DEV[แก้ Code ใน VS Code] --> LOCAL[ตรวจ local: npm run lint / build]
  LOCAL --> COMMIT[Git commit]
  COMMIT --> PUSH[Git push]
  PUSH --> GH[GitHub repository]
  GH -->|Frontend source| VER[Vercel]
  VER --> VBUILD[npm dependencies + Vite build]
  VBUILD --> DIST[Static assets: dist]
  DIST --> BROWSER[Browser ผ่าน HTTPS]

  GH -->|Backend source| REN[Render]
  REN -->|Root directory backend; npm ci| INSTALL[ติดตั้ง dependencies]
  INSTALL --> START[npm start: node src/server.js]
  START --> ENV[Render environment: PORT, DB_*, CORS_ORIGINS]
  ENV --> DBPOOL[mysql2 pool]
  DBPOOL --> TIDB[TiDB Cloud]

  BROWSER -->|HTTPS REST / WSS| REN
```

ขั้นตอนใช้งานจริงตาม README:

1. พัฒนาในเครื่อง; Frontend ใช้ `npm run dev` ที่ repository root และ Backend ใช้ `npm run dev` ใน `backend`
2. สร้าง commit แล้ว push ไป GitHub
3. Vercel Build Frontend จาก root; `VITE_API_BASE_URL` ต้องตั้งใน Vercel Environment Settings ก่อน Build เพราะ Vite ฝังค่านี้ใน bundle
4. Render ใช้ root directory `backend`, `npm ci`, `npm start`; Render กำหนด `PORT` และ DB/CORS environment variables
5. Backend เปิด connection ไป TiDB Cloud; firewall ของ TiDB ต้องอนุญาต outbound IP ของ Render ตามการตั้งค่าบริการ
6. Browser โหลด static assets จาก Vercel แล้วส่ง API requests และ WebSocket ไป Render

README ระบุให้ตั้ง `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_SSL=true`, `CORS_ORIGINS` ใน Render และตั้ง `VITE_API_BASE_URL` ใน Vercel ห้ามนำรหัสผ่าน DB ไปใส่ Vercel เพราะ Frontend เป็นไฟล์ที่ผู้ใช้ดาวน์โหลดได้

`npm start` ของ Backend ไม่ได้อ่านไฟล์ `.env` เอง; Production ต้องรับค่าจาก Render Environment Settings ส่วน `npm run dev` มี Node option `--env-file=.env` สำหรับ local development

### ข้อสังเกตการ Deploy ที่ตรวจพบ

- ไม่มี `vercel.json` ใน repository และตรวจ URL ปัจจุบันพบว่า `/` ตอบ 200 แต่เปิด `https://bell-orange-farm-frontend.vercel.app/admin` โดยตรงตอบ 404 แม้การกด Admin จากหน้าแรกจะทำงานแบบ Client-side route ได้ การเปิด/Refresh route ย่อยต้องเพิ่ม SPA rewrite/fallback ใน Vercel หากต้องการให้ URL `/admin` ใช้ได้โดยตรง
- การ Deploy ปกติในโปรเจกต์นี้ผูกกับ GitHub/Provider configuration; การแก้ค่า Environment Variables ต้อง Redeploy Frontend/Backend ที่เกี่ยวข้อง
- Render Free Web Service อาจ sleep เมื่อไม่มี traffic ตามข้อจำกัดที่ README อ้างถึง; Client จะพยายาม reconnect WebSocket และโหลดข้อมูลใหม่เมื่อเชื่อมได้

<a id="part-8"></a>
## 8. Tools & Services Dictionary

| Tool/Service | Category | ใช้ตรงไหนในโปรเจกต์ | จำเป็นไหม / สถานะ |
|---|---|---|---|
| JavaScript | Programming Language | React UI และ Node Backend | จำเป็น |
| HTML | Markup Language | `index.html` เป็น shell ของ Frontend | จำเป็น |
| CSS | Styling Language | `src/index.css`, `src/App.css` | จำเป็นต่อหน้าตาเว็บปัจจุบัน |
| React | Framework/UI Library | Components, state และ render | จำเป็น |
| React Router | Library | route `/` และ `/admin` | ใช้จริง |
| Express | Backend Framework | Middleware, routes, errors | จำเป็นต่อ API ปัจจุบัน |
| Vite | Dev/Build Tool | Dev server และสร้าง `dist` | ใช้จริง |
| `mysql2` | Library/Database Driver | MySQL-compatible protocol, SQL, pool | จำเป็นต่อ Backend ปัจจุบัน |
| `ws` | Library | WebSocket server | ใช้จริงสำหรับ realtime |
| Fetch API | Browser API | REST request จาก Frontend | ใช้จริง; ไม่ใช่ npm package |
| WebSocket API | Browser API / Communication | รับ event realtime | ใช้จริง; Browser มี API ให้ |
| SQL | Database Language | CRUD กับ `oranges` | จำเป็น |
| npm | Package manager | ติดตั้ง package, scripts, lockfiles | ใช้จริง |
| Node.js | Runtime | รัน Backend และ npm tooling | จำเป็น |
| Git | Version Control | เก็บ commits ใน local | ใช้จริง |
| GitHub | Repository Hosting | Remote source repository | ใช้จริง |
| Vercel | Frontend Hosting | ให้บริการ Frontend ผ่าน HTTPS | ใช้จริงตาม URL/README |
| Render | Backend Hosting | รัน Express Web Service | ใช้จริงตาม URL/README |
| TiDB Cloud | Managed Database | เก็บข้อมูลถาวร | ใช้จริงตาม README/configuration |
| VS Code / Copilot SDK | Development Environment | ใช้แก้ไขและอธิบาย source ใน workspace นี้ | เครื่องมือพัฒนา ไม่ใช่ app dependency |
| PowerShell / Terminal | Development Tool | เรียก Git, npm, Node และตรวจไฟล์ | ใช้จริงใน workspace นี้ |
| Browser | Runtime / Debugging surface | รัน React และเรียก API | จำเป็นสำหรับผู้ใช้ |
| Browser DevTools | Debugging Tool | ดู Network, Console, WebSocket ระหว่างแก้ปัญหา | มีประโยชน์; ไม่ใช่ dependency |
| Postman / Thunder Client | API Testing Tool | อาจใช้ส่ง REST requests ด้วยมือ | ไม่พบหลักฐานใน repo ว่าติดตั้งหรือใช้; เป็นตัวเลือก |
| ESLint | Linting Tool | `npm run lint` ตรวจ source | ใช้จริง |
| React Testing Library / Jest / Vitest | Testing Tools | — | ไม่พบใน dependencies/scripts; ยังไม่มี automated test runner ระบุ |

คำแยกประเภท: **Language** ใช้เขียนคำสั่ง, **Framework/Library** ช่วยประกอบโปรแกรม, **Tool** ช่วยพัฒนา/ตรวจ/Build, **Platform/Hosting** ให้บริการโปรแกรมบน Internet, **Database** เก็บข้อมูลถาวร

<a id="part-9"></a>
## 9. Security และ Best Practices

### สิ่งที่ระบบทำอยู่

- **ไม่ Commit `.env`:** root `.gitignore` ignore `/.env` และ `backend/.gitignore` ignore `.env`; repository มี `.env.example` สำหรับค่าตัวอย่าง/placeholder แทนค่าลับ
- **ไม่ใส่ Database Password ใน Frontend:** React bundle ส่งไปถึง Browser ทุกคนอ่านได้; ค่า `VITE_*` ไม่ใช่ secret
- **ใช้ Environment Variables:** Backend อ่าน DB settings จาก `process.env`; Production values อยู่ใน Render/Vercel settings ไม่ควร hardcode
- **จำกัด CORS Origin:** HTTP และ WebSocket ตรวจ Origin กับ allowlist ที่ประกอบจาก local origins และ `CORS_ORIGINS`
- **ใช้ HTTPS/WSS ใน Production:** เข้ารหัสการรับส่งระหว่าง Browser กับ Hosting; Backend ตั้ง SSL option ของ DB เมื่อ `DB_SSL=true` และ `rejectUnauthorized: true`
- **ใช้ Parameterized Queries:** Controller ส่ง SQL และ values แยกกัน เช่น `WHERE id = ?` ลด SQL Injection
- **ตรวจ input:** ชื่อถูก trim, ต้องไม่ว่าง, จำกัด 100 ตัวอักษร; ID ต้องเป็น integer บวก
- **แยก error response จาก log:** Backend log รายละเอียด server-side แต่ตอบ `Internal server error.` ให้ Client ไม่ส่ง SQL/stack trace กลับโดยตรง

### แนวคิดความเสี่ยงและขอบเขต

- **SQL Injection:** เกิดเมื่อเอาข้อความจากผู้ใช้ไปต่อเป็น SQL statement โดยตรง เช่น `"... WHERE name = '" + name`; ผู้โจมตีอาจเปลี่ยนความหมาย query ได้ ใช้ placeholders แทนการต่อ string
- **CORS ไม่ใช่ Authentication:** CORS เป็นกฎที่ Browser ใช้ควบคุม cross-origin JavaScript; ไม่ได้ป้องกัน `curl`, server-to-server requests หรือผู้ใช้เรียก API โดยตรง
- **Authentication/Authorization ยังไม่มี:** ไม่พบระบบ Login, role หรือ server-side permission ใน routes ปัจจุบัน ปุ่ม Admin เป็นเพียง UI ไม่ใช่การป้องกัน API หากข้อมูล/การแก้ไขต้องจำกัดผู้ใช้ ควรเพิ่ม auth และตรวจสิทธิ์ใน Backend ก่อนเปิดใช้งานสาธารณะ
- **จำกัด `maxPayload` ไม่เท่ากับ Auth:** WebSocket จำกัด payload และ Origin แต่ยังไม่มี identity/permission; event ปัจจุบันเป็นข้อความแจ้งเปลี่ยน ไม่ใช่ข้อมูลลับ
- **Realtime เป็น in-memory ต่อ process:** EventEmitter ส่งระหว่าง WebSocket clients ที่อยู่บน Render process เดียวกัน หาก Scale Backend หลาย instance ต้องใช้ shared Pub/Sub/message broker หรือกลไกกระจาย event ระหว่าง instance
- **Public API/Rate limiting:** ไม่พบ rate limiter หรือ authentication middleware; หาก API เปิดสาธารณะ ควรประเมิน abuse protection, logging, backups และการจำกัดสิทธิ์ตามความเหมาะสม
- **ไม่เปิดเผย Credentials:** หลีกเลี่ยง paste `.env` ใน Chat, issue, log สาธารณะ หรือ Frontend; หาก secret เคยถูก Commit ให้ rotate/revoke ก่อน แม้ภายหลังลบออกจากไฟล์แล้ว

<a id="part-10"></a>
## 10. Roadmap การเรียนรู้

เรียงจากสิ่งที่ใช้ทำความเข้าใจโค้ดปัจจุบัน ไปสู่การออกแบบระบบที่ปลอดภัยและขยายได้:

| ลำดับ | หัวข้อ | สิ่งที่ควรเรียนและฝึกกับ Orange Farm | ทำไมสำคัญ |
|---:|---|---|---|
| 1 | HTML / CSS / JavaScript | DOM, semantic HTML, CSS layout/responsive, ES modules, async/await, Promise, JSON และ error handling | เป็นพื้นฐานของ UI, event และ Fetch |
| 2 | React | Component, props, `useState`, `useEffect`, controlled form, render lifecycle และการจัดการ loading/error | เข้าใจว่า `App` ถือข้อมูลแล้ว Dashboard/Admin รับ props อย่างไร |
| 3 | REST API | Resource, URL, GET/POST/PUT/DELETE, JSON, status code, CORS และ idempotency | เชื่อม UI กับ Backend อย่างคาดเดาได้ |
| 4 | Node.js / Express | HTTP server, middleware, Router, Controller, error middleware, async errors และ environment variables | เข้าใจ request lifecycle และการแบ่งชั้น Backend |
| 5 | SQL / MySQL concepts / TiDB | SELECT/INSERT/UPDATE/DELETE, constraints, indexes, transactions, connection pool, TLS และ MySQL compatibility | ทำงานกับข้อมูลจริงและป้องกันข้อมูลผิด/ซ้ำ |
| 6 | Git / GitHub | status/diff, branch, commit, push/pull, PR, conflict resolution และ secret scanning | ทำงานร่วมกันและย้อนกลับการเปลี่ยนแปลงได้ |
| 7 | Deployment / Hosting | Build output, environment per stage, DNS/HTTPS, logs, deploy rollback, Vercel rewrites และ Render service settings | เชื่อม local code กับ Production ได้และวิเคราะห์ปัญหา deployment |
| 8 | Authentication / Authorization | Password hashing, session/cookie หรือ token, roles, middleware, CSRF/CORS และ permission checks ใน Backend | ปัจจุบันหน้า Admin และ API ยังไม่มีการยืนยันสิทธิ์ |
| 9 | Real-time Communication | WebSocket handshake, lifecycle/reconnect, heartbeat, event design, backpressure และ Pub/Sub สำหรับหลาย instance | เข้าใจ `ws` ปัจจุบันและวิธีขยาย beyond process เดียว |
| 10 | System Architecture | Layering, failure modes, observability, test strategy, schema migration, backup/restore, scaling และ threat modeling | ช่วยตัดสินใจเรื่อง reliability/security ก่อนระบบโต |

### แบบฝึกต่อยอดที่แนะนำ

1. เพิ่ม API integration tests สำหรับ status codes, duplicate names และ invalid IDs โดย mock/test database อย่างปลอดภัย
2. เพิ่ม SPA fallback ของ Vercel และทดสอบเปิด/refresh `/admin` โดยตรง
3. ออกแบบ authentication/authorization สำหรับ Admin โดยตรวจสิทธิ์ฝั่ง Backend ไม่ใช่ซ่อนปุ่มใน Frontend
4. เพิ่ม migration และ backup/restore workflow ก่อนเปลี่ยน schema
5. หากเพิ่ม Render instances ให้ออกแบบ Pub/Sub กลางก่อนคาดหวังว่า WebSocket event จะข้าม instance ได้

<a id="glossary"></a>
## 11. คำศัพท์สำคัญ

| คำศัพท์ | อธิบายสั้น ๆ |
|---|---|
| API | ข้อตกลงและช่องทางให้โปรแกรมหนึ่งเรียกความสามารถ/ข้อมูลของอีกโปรแกรม |
| Endpoint | URL และ HTTP method ที่ใช้เรียกงานหนึ่ง เช่น `GET /api/oranges` |
| Middleware | ฟังก์ชันที่ทำงานระหว่างรับ request กับ route เช่น CORS และ JSON parser |
| Controller | ส่วนที่ตรวจ input, เรียก database และกำหนด response |
| State | ข้อมูลที่ UI ถืออยู่ในหน่วยความจำและใช้ render; ไม่ใช่ที่เก็บถาวร |
| Persistence | การเก็บข้อมูลให้คงอยู่หลังปิด/Refresh Browser; ในโปรเจกต์ทำโดย TiDB |
| Origin | scheme + host + port ของหน้าเว็บ เช่น `https://bell-orange-farm-frontend.vercel.app` |
| CORS | กฎให้ Browser ตัดสินว่า JavaScript จาก Origin หนึ่งอ่าน response ของอีก Origin ได้หรือไม่ |
| WebSocket | ช่องทางเชื่อมต่อสองทางที่คงอยู่; Orange Farm ใช้ server-to-client event เพื่อบอกให้โหลดข้อมูลใหม่ |
| Build artifact | ผลลัพธ์จากขั้น Build; สำหรับ Frontend คือ static files ใน `dist` |
| Lockfile | ไฟล์บันทึก dependency versions ที่ resolve แล้วเพื่อให้ติดตั้งซ้ำได้ใกล้เคียงเดิม |
| Environment Variable | ค่า configuration ที่ส่งให้ process โดยไม่ฝังเป็น literal ใน source |

---

## สรุปจำง่าย

**React ใน Browser** ดูแล UI และ state ชั่วคราว → **Fetch/REST** ส่ง CRUD ไป **Express บน Render** → Controller ใช้ **mysql2 pool** ส่ง parameterized SQL ผ่าน MySQL-compatible protocol ไป **TiDB Cloud** → ผลลัพธ์กลับเป็น JSON ให้ React แสดง ส่วน **WebSocket** ส่งเพียง event เพื่อกระตุ้นให้ทุก client โหลดข้อมูลล่าสุดอีกครั้ง ข้อมูลถาวรจึงอยู่ใน Database ไม่ใช่ Browser.
