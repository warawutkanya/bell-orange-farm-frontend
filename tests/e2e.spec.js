import { expect, test } from '@playwright/test'
import { getCashBasisRevenue } from '../src/features/finance/salesAnalytics.js'
import { createInitialData } from '../src/context/orangeFarmInitialData.js'

const storageKey = 'orange-farm-data-v1'
const baseURL = 'http://127.0.0.1:4173'
const baseChannels = ['The Mall', 'TikTok', 'ราดหน้า', 'ขายส่ง (กก.)', 'ทั่วไป (กล่อง)']

let context
let page
let tvPage
let wholesaleOrderId
let tiktokOrderId
let preorderOrderId
let claimId
let hiaSeedOrderId
let initialStock
let orchardReceivingRecord
let finalMetrics
let websocketConnectionCount = 0
let farmApiState
let farmApiRevision = 1
let e2eDate
let hangAuthSessionRequest = false

async function login(username) {
  await page.getByLabel('ชื่อผู้ใช้').fill(username)
  await page.getByLabel('รหัสผ่าน').fill('1234')
  await page.getByRole('button', { name: 'เข้าสู่ระบบ' }).click()
  await expect(page.getByRole('button', { name: 'ออกจากระบบ' })).toBeVisible()
}

async function logout() {
  await page.getByRole('button', { name: 'ออกจากระบบ' }).click()
  await expect(page.getByLabel('ชื่อผู้ใช้')).toBeVisible()
}

async function getFarmData(targetPage = page) {
  return targetPage.evaluate((key) => JSON.parse(localStorage.getItem(key)), storageKey)
}

async function visit(path, heading) {
  await page.goto(`${baseURL}${path}`)
  await expect(
    page.locator('.page-content').getByRole('heading', { name: heading, exact: true }),
  ).toBeVisible()
}

async function expandSidebar() {
  const navigation = page.getByRole('navigation', { name: 'เมนูหลัก' })
  for (const group of await navigation.locator('details').all()) {
    if (await group.getAttribute('open') === null) {
      await group.locator('summary').click()
    }
  }
  return navigation
}

async function selectCustomer(searchText) {
  await page.getByLabel('ค้นหาลูกค้า (ชื่อหรือเบอร์โทร)').fill(searchText)
  await page.getByRole('option').filter({ hasText: searchText }).click()
}

async function addProductQuantity(productName, quantity) {
  const product = page
    .locator('article.product-row')
    .filter({ hasText: productName })
  const addButton = product.getByRole('button', { name: `เพิ่ม ${productName}` })
  for (let index = 0; index < quantity; index += 1) {
    await addButton.click()
  }
}

async function getCreatedOrderId() {
  const message = page.locator('.orders-success').filter({ hasText: 'บันทึกบิล' })
  await expect(message).toBeVisible()
  const match = (await message.textContent()).match(/ORD-\d{8}-\d+/)
  expect(match).not.toBeNull()
  return match[0]
}

function futureDateKey(daysAhead) {
  const date = new Date(e2eDate)
  date.setDate(date.getDate() + daysAhead)
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')
}

function formatCurrency(value) {
  return Number(value).toLocaleString('th-TH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

test.describe.serial('Orange Farm full-system browser E2E', () => {
  test.beforeAll(async ({ browser }) => {
    farmApiState = createInitialData()
    const seedOrderDate = farmApiState.orders.find((order) => order.status === 'packing').date
    e2eDate = new Date(`${seedOrderDate}T12:00:00`)
    context = await browser.newContext()
    // Keep date-sensitive UI checks aligned with fixture dates if the suite crosses midnight.
    await context.addInitScript((fixedTime) => {
      const RealDate = Date
      class FixedDate extends RealDate {
        constructor(...args) {
          if (args.length === 0) {
            super(fixedTime)
          } else {
            super(...args)
          }
        }

        static now() {
          return fixedTime
        }
      }
      window.Date = FixedDate
    }, e2eDate.getTime())
    await context.addInitScript(() => {
      if (!localStorage.getItem('__orange_farm_e2e_initialized')) {
        localStorage.clear()
        localStorage.setItem('__orange_farm_e2e_initialized', '1')
      }
    })
    await context.route('**/api/auth/session', async (route) => {
      if (hangAuthSessionRequest) {
        await new Promise(() => {})
        return
      }
      const cookie = route.request().headers().cookie || ''
      const role = cookie.match(/orange-farm-e2e-role=(admin|order_taker|staff)/)?.[1]
      if (!role) {
        await route.fulfill({ status: 401, body: '' })
        return
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ role }),
      })
    })
    await context.route('**/api/auth/login', async (route) => {
      const credentials = route.request().postDataJSON()
      const role = ['admin', 'order_taker', 'staff'].includes(credentials.username)
        ? credentials.username
        : null
      if (!role || credentials.password !== '1234') {
        await route.fulfill({ status: 401, body: '' })
        return
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: {
          'Set-Cookie': `orange-farm-e2e-role=${role}; Path=/; SameSite=Lax`,
        },
        body: JSON.stringify({ role }),
      })
    })
    await context.route('**/api/auth/logout', async (route) => {
      await route.fulfill({
        status: 200,
        headers: {
          'Set-Cookie': 'orange-farm-e2e-role=; Path=/; Max-Age=0; SameSite=Lax',
        },
        body: '',
      })
    })
    farmApiRevision = 1
    await context.route('**/api/state', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ revision: farmApiRevision, data: farmApiState }),
        })
        return
      }
      const payload = route.request().postDataJSON()
      farmApiState = payload.data
      farmApiRevision += 1
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ revision: farmApiRevision, data: farmApiState }),
      })
    })
    await context.route('**/api/health', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'ok', realtime: false }),
      })
    })
    await context.routeWebSocket('ws://127.0.0.1:4173/api/events', (socket) => {
      websocketConnectionCount += 1
      socket.close()
    })
    page = await context.newPage()
  })

  test.afterAll(async () => {
    await context?.close()
  })

  test('shows a retryable login screen when the session endpoint times out', async () => {
    const timeoutPage = await context.newPage()
    hangAuthSessionRequest = true
    try {
      await timeoutPage.goto(baseURL)
      await expect(timeoutPage.getByRole('alert')).toContainText('Backend ไม่ตอบกลับ', {
        timeout: 15000,
      })
      const retryButton = timeoutPage.getByRole('button', { name: 'ลองเชื่อมต่อใหม่' })
      await expect(retryButton).toBeVisible()
      hangAuthSessionRequest = false
      await retryButton.click()
      await expect(timeoutPage.locator('#login-username')).toBeVisible()
    } finally {
      hangAuthSessionRequest = false
      await timeoutPage.close()
    }
  })

  test('Admin: clears old browser data, configures master data, product/pricing, and opens all 19 pages', async () => {
    await page.goto(baseURL)
    await login('admin')
    await expect(page).toHaveURL(/\/finance\/sales$/)
    await visit('/monitor/tv', 'สถานะการจัดออเดอร์')
    await expect(page.getByText('Local-only · ใช้ข้อมูลในเครื่อง')).toBeVisible()
    expect(websocketConnectionCount).toBe(0)

    await page.waitForFunction((key) => localStorage.getItem(key) !== null, storageKey)
    const seed = await getFarmData()
    expect(seed.stockLots.map((lot) => lot.id)).toEqual([
      'LOT-20261120-01',
      'LOT-20261122-01',
    ])
    expect(seed.stockLots[0]).toMatchObject({
      source: 'สวนเราเอง',
      sourceName: 'แปลง A สวนส้มฝาง อ.ฝาง จ.เชียงใหม่',
      receivedKg: 1500,
      costPerKg: 28.5,
    })
    expect(seed.stockLots[1]).toMatchObject({
      source: 'แผงนอก',
      sourceName: 'แผงเฮียชัย ตลาดมโนราห์',
      receivedKg: 800,
    })
    expect(seed.customers.map((customer) => customer.name)).toContain('เฮียตี๋ ค้าส่งผลไม้')
    expect(seed.customers.map((customer) => customer.name)).toContain('เจ๊หงส์ ส้มสด')
    expect(seed.customers.map((customer) => customer.name)).toContain(
      'Gourmet Market - The Mall Siam Paragon',
    )
    expect(seed.customers.filter((customer) => customer.name.includes('ร้านราดหน้าป้าภา'))).toHaveLength(3)
    expect(seed.customers.map((customer) => customer.name)).toContain('คุณน้ำฝน (TikTok Shop)')

    let navigation = await expandSidebar()
    await expect(navigation.getByRole('link')).toHaveCount(19)

    await visit('/system/settings', 'ตั้งค่าระบบ')
    await page.getByLabel('เพิ่มเบอร์ส้ม').fill('7')
    await page.getByRole('button', { name: 'เพิ่มเบอร์' }).click()
    await expect(page.locator('.erp-success')).toContainText('เพิ่มเบอร์ 7')

    const boxCard = page.locator('.master-data-card').filter({ hasText: 'รูปแบบกล่อง' })
    await boxCard.getByLabel('เพิ่มรูปแบบกล่อง').fill('กล่องทดสอบ E2E')
    await boxCard.getByRole('button', { name: 'เพิ่ม', exact: true }).click()
    await expect(boxCard).toContainText('กล่องทดสอบ E2E')

    const basketCard = page.locator('.master-data-card').filter({ hasText: 'ประเภทตะกร้า' })
    await basketCard.getByLabel('เพิ่มประเภทตะกร้า').fill('ตะกร้าทดสอบ E2E')
    await basketCard.getByRole('button', { name: 'เพิ่ม', exact: true }).click()
    await expect(basketCard).toContainText('ตะกร้าทดสอบ E2E')

    const branchCard = page.locator('.master-data-card').filter({ hasText: 'รายชื่อสาขา' })
    await branchCard.getByLabel('เพิ่มรายชื่อสาขา').fill('สาขาทดสอบ E2E')
    await branchCard.getByRole('button', { name: 'เพิ่ม', exact: true }).click()
    await expect(branchCard).toContainText('สาขาทดสอบ E2E')

    const customProductName = 'กิ๊ฟเซ็ตฝาง 24 ลูก เบอร์ 5 E2E'
    await visit('/products/builder', 'สร้างสินค้า')
    await page.getByLabel('ชื่อสินค้า').fill(customProductName)
    await page.getByLabel('รูปแบบสินค้า').selectOption('counted-box')
    await page.getByLabel('เบอร์ส้มที่ผูก').selectOption('5')
    await page.getByLabel('กล่องเปล่าที่ใช้').selectOption('กิ๊ฟเซ็ต 24 ลูกเบอร์ 5')
    await page.getByLabel('น้ำหนักส้มต่อกล่อง (กก.)').fill('6')
    await page.getByLabel(/ราคาขายเริ่มต้น/).fill('999')
    await page.getByRole('button', { name: 'เพิ่มสินค้า' }).click()
    await expect(page.locator('.erp-success')).toContainText(customProductName)
    const createdProduct = (await getFarmData()).products.find(
      (product) => product.name === customProductName,
    )
    expect(createdProduct).toMatchObject({
      grade: '5',
      boxStockKey: 'กิ๊ฟเซ็ต 24 ลูกเบอร์ 5',
      kgPerUnit: 6,
    })

    await visit('/products/pricing', 'เมทริกซ์ราคาขาย')
    await page.getByLabel('เพิ่มช่องทางขาย').fill('Shopee E2E')
    await page.getByRole('button', { name: 'เพิ่มช่องทาง' }).click()
    await expect(page.locator('.erp-success')).toContainText('Shopee E2E')
    const expectedPrices = {
      'The Mall': 1290,
      TikTok: 1250,
      ราดหน้า: 1190,
      'ขายส่ง (กก.)': 1100,
      'ทั่วไป (กล่อง)': 1275,
    }
    for (const [channel, price] of Object.entries(expectedPrices)) {
      await page.getByLabel(`ราคา ${customProductName} - ${channel}`).fill(String(price))
    }
    await visit('/products/catalog', 'แคตตาล็อกสินค้า')
    const catalogCard = page
      .locator('.product-catalog-card')
      .filter({ hasText: customProductName })
    for (const [channel, price] of Object.entries(expectedPrices)) {
      await expect(catalogCard).toContainText(channel)
      await expect(catalogCard).toContainText(`${formatCurrency(price)} บาท`)
    }
    await expect(catalogCard).toContainText('Shopee E2E')

    const pages = [
      ['/monitor/tv', 'สถานะการจัดออเดอร์'],
      ['/monitor/packing', 'สรุปยอดแพ็คประจำวัน'],
      ['/orders/intake', 'รับออเดอร์'],
      ['/orders/daily', 'ออเดอร์ประจำวัน'],
      ['/orders/preorder', 'พรีออเดอร์'],
      ['/orders/transfer', 'โยกส้มระหว่างบิล'],
      ['/orders/claims', 'แจ้งเคลมสินค้า'],
      ['/orders/archive', 'ประวัติบิลย้อนหลัง'],
      ['/warehouse/stock', 'ภาพรวมสต็อก'],
      ['/warehouse/receiving', 'รับส้มเข้าคลัง'],
      ['/warehouse/outbound', 'ส่งออกและคืนตะกร้า'],
      ['/warehouse/audit', 'ตรวจนับสต็อก'],
      ['/products/catalog', 'แคตตาล็อกสินค้า'],
      ['/products/builder', 'สร้างสินค้า'],
      ['/products/pricing', 'เมทริกซ์ราคาขาย'],
      ['/finance/apar', 'ลูกหนี้และเจ้าหนี้'],
      ['/finance/sales', 'วิเคราะห์ยอดขาย'],
      ['/system/customers', 'ทะเบียนลูกค้า'],
      ['/system/settings', 'ตั้งค่าระบบ'],
    ]
    for (const [path, heading] of pages) {
      await visit(path, heading)
    }
    await visit('/warehouse/stock', 'ภาพรวมสต็อก')
    await expect(page.getByRole('button', { name: 'รับคืน' }).first()).toBeVisible()
    await expect(page.getByRole('button', { name: 'เพิ่มสต็อก / รับส้มเข้า' })).toBeVisible()
    await visit('/orders/preorder', 'พรีออเดอร์')
    await expect(page.getByRole('button', { name: 'ยกเลิกพรีออเดอร์' }).first()).toBeVisible()
    await visit('/orders/daily', 'ออเดอร์ประจำวัน')
    await expect(page.getByRole('button', { name: 'ยกเลิกบิล' }).first()).toBeVisible()
  })

  test('Order Taker: creates wholesale, TikTok, and preorder bills; prints and claims', async () => {
    await logout()
    await login('order_taker')
    await expect(page).toHaveURL(/\/orders\/intake$/)
    let navigation = await expandSidebar()
    await expect(navigation.getByRole('link')).toHaveCount(8)

    await visit('/warehouse/stock', 'ภาพรวมสต็อก')
    await expect(page.getByRole('button', { name: 'รับคืน' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'เพิ่มสต็อก / รับส้มเข้า' })).toHaveCount(0)
    await visit('/orders/preorder', 'พรีออเดอร์')
    await expect(page.getByRole('button', { name: 'ยกเลิกพรีออเดอร์' })).toHaveCount(0)
    await page.goto(`${baseURL}/finance/apar`)
    await expect(page).toHaveURL(/\/orders\/intake$/)
    await visit('/orders/intake', 'รับออเดอร์')
    initialStock = await getFarmData()
    const wholesaleToday = futureDateKey(0)

    await selectCustomer('เฮียตี๋ ค้าส่งผลไม้')
    await page.getByLabel('ช่องทางขาย').selectOption('ขายส่ง (กก.)')
    await page.getByLabel('วันนัดจัดส่ง').fill(wholesaleToday)
    await page.getByLabel('จำนวนตะกร้าที่ติดไป (ใบ)').fill('5')
    await addProductQuantity('ส้มสายน้ำผึ้ง เบอร์ 5', 100)
    await page.getByRole('radio', { name: 'ลงบัญชีเครดิต (AR)' }).check()
    await expect(page.locator('.order-summary-card')).toContainText('100 กก.')
    await page.getByRole('button', { name: 'บันทึกออเดอร์' }).click()
    wholesaleOrderId = await getCreatedOrderId()

    tvPage = await context.newPage()
    await tvPage.goto(`${baseURL}/monitor/tv`)
    await expect(tvPage.getByRole('heading', { name: 'สถานะการจัดออเดอร์' })).toBeVisible()

    await visit('/monitor/packing', 'สรุปยอดแพ็คประจำวัน')
    await expect(page.getByRole('heading', { name: 'สรุปยอดแพ็คประจำวัน' })).toBeVisible()
    await visit('/orders/intake', 'รับออเดอร์')
    await selectCustomer('คุณน้ำฝน')
    await page.getByLabel('ช่องทางขาย').selectOption('TikTok')
    await page.getByLabel('วันนัดจัดส่ง').fill(wholesaleToday)
    await page.getByLabel('จำนวนตะกร้าที่ติดไป (ใบ)').fill('0')
    await addProductQuantity('กล่อง TikTok ส้มสายน้ำผึ้ง 3 กก.', 5)
    await addProductQuantity('กล่องหูหิ้วทอง ส้มสายน้ำผึ้ง 5 กก.', 2)
    await page.getByRole('button', { name: 'บันทึกออเดอร์' }).click()
    tiktokOrderId = await getCreatedOrderId()
    await expect(
      tvPage.locator('.monitor-order-card').filter({ hasText: tiktokOrderId }),
    ).toContainText('คุณน้ำฝน (TikTok Shop)')

    await visit('/orders/intake', 'รับออเดอร์')
    await selectCustomer('Gourmet Market')
    await page.getByLabel('ช่องทางขาย').selectOption('The Mall')
    await page.getByLabel('วันนัดจัดส่ง').fill(futureDateKey(7))
    await page.getByLabel('จำนวนตะกร้าที่ติดไป (ใบ)').fill('0')
    await addProductQuantity('กล่องหูหิ้วทอง ส้มสายน้ำผึ้ง 5 กก.', 16)
    await page.getByLabel('บันทึกเป็นพรีออเดอร์ (ยังไม่ตัดสต็อก)').check()
    await page.getByLabel('เงินมัดจำ (บาท)').fill('5000')
    await page.getByRole('button', { name: 'บันทึกออเดอร์' }).click()
    preorderOrderId = await getCreatedOrderId()

    await visit('/orders/preorder', 'พรีออเดอร์')
    await expect(page.locator('.preorder-card').filter({ hasText: preorderOrderId })).toContainText(
      'มัดจำ 5,000.00 บาท',
    )

    await visit('/orders/daily', 'ออเดอร์ประจำวัน')
    await expect(page.getByRole('button', { name: 'ยกเลิกบิล' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'รับชำระ AR' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'โยกส้ม' })).toHaveCount(0)
    for (const orderId of [wholesaleOrderId, tiktokOrderId, preorderOrderId]) {
      await expect(page.getByRole('row').filter({ hasText: orderId })).toBeVisible()
    }
    const wholesaleRow = page.getByRole('row').filter({ hasText: wholesaleOrderId })
    const stockBeforeEdit = await getFarmData()
    await wholesaleRow.getByRole('button', { name: 'แก้ไขบิล' }).click()
    const editDialog = page.getByRole('dialog')
    await editDialog.getByLabel('ที่อยู่จัดส่ง').fill('ที่อยู่ทดสอบหลังแก้ไข')
    await editDialog.getByLabel('วันส่ง').fill(futureDateKey(2))
    await editDialog.getByLabel('หมายเหตุ').fill('แก้ไขข้อมูลจัดส่ง')
    await editDialog.getByLabel('จำนวนสินค้าแถว 1').fill('90')
    await editDialog.getByRole('button', { name: 'บันทึกการแก้ไข' }).click()
    await expect(page.getByRole('row').filter({ hasText: wholesaleOrderId })).toContainText('90 กก.')
    const stockAfterEdit = await getFarmData()
    expect(stockAfterEdit.orangeKgStock['5']).toBe(stockBeforeEdit.orangeKgStock['5'] + 10)

    await wholesaleRow.getByRole('button', { name: 'พิมพ์สลิป QR' }).click()
    const qrDialog = page.getByRole('dialog')
    await expect(qrDialog.getByRole('heading', { name: 'สลิป QR อ้างอิงบิล' })).toBeVisible()
    await expect(qrDialog.getByRole('img', { name: `QR อ้างอิงบิล ${wholesaleOrderId}` })).toBeVisible()
    await qrDialog.getByRole('button', { name: 'ปิด' }).click()
    await page.getByRole('row').filter({ hasText: wholesaleOrderId })
      .getByRole('button', { name: 'พิมพ์ใบส่งของ' }).click()
    const deliveryDialog = page.getByRole('dialog')
    await expect(deliveryDialog.getByRole('heading', { name: 'ใบส่งสินค้า' })).toBeVisible()
    await deliveryDialog.getByRole('button', { name: 'ปิด' }).click()

    hiaSeedOrderId = initialStock.orders.find(
      (order) => order.customerId === 'CUS-001',
    ).id

    await visit('/orders/claims', 'แจ้งเคลมสินค้า')
    await page.getByLabel('เลขบิล / ลูกค้า').selectOption(hiaSeedOrderId)
    await page.getByLabel('ประเภทปัญหา').selectOption('ส้มเน่า')
    await page.getByLabel('เบอร์ส้มที่เคลม').selectOption('5')
    await page.getByLabel('จำนวนสินค้า').fill('5')
    await page.getByLabel('แนวทางแก้ไข').selectOption('replace')
    await page.getByLabel('รายละเอียดเพิ่มเติม').fill('ทดสอบเคลมส้มเน่าจากเที่ยวส่ง')
    await page.getByRole('button', { name: 'บันทึกเคลม' }).click()
    const claimMessage = await page.locator('.orders-success').textContent()
    claimId = claimMessage.match(/CL-\d+/)?.[0]
    expect(claimId).toBeTruthy()
    const claimRow = page.locator('tr').filter({ hasText: '5 กก. · เบอร์ 5' })
    await expect(claimRow).toContainText('5 กก.')
    await expect(page.getByRole('button', { name: 'ถอนเคสเคลม' })).toHaveCount(0)
    await claimRow.getByRole('button', { name: 'ดำเนินการปิดเคลม' }).click()
    await expect(claimRow).toContainText('ตัดสต็อก')

    await page.goto(`${baseURL}/orders/archive`)
    await expect(page).toHaveURL(/\/orders\/intake$/)
  })

  test('Staff: advances TV work, transfers remaining oranges, and is restricted from admin pages', async () => {
    await logout()
    await login('staff')
    let navigation = await expandSidebar()
    await expect(navigation.getByRole('link')).toHaveCount(8)
    await page.goto(`${baseURL}/products/catalog`)
    await expect(page).toHaveURL(/\/monitor\/tv$/)

    await visit('/monitor/tv', 'สถานะการจัดออเดอร์')
    await expect(page.locator('.tv-monitor-column')).toHaveCount(3)
    for (const title of ['กำลังจัด', 'จัดเสร็จ', 'ส่งแล้ว']) {
      await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible()
    }
    let wholesaleCard = page.locator('.monitor-order-card').filter({ hasText: wholesaleOrderId })
    await expect(wholesaleCard).toContainText('กำลังจัด')
    await wholesaleCard.getByRole('button', { name: 'จัดเสร็จ' }).click()
    wholesaleCard = page.locator('.monitor-order-card').filter({ hasText: wholesaleOrderId })
    await expect(wholesaleCard).toContainText('จัดเสร็จ')
    await wholesaleCard.getByRole('button', { name: 'ส่งแล้ว' }).click()
    await expect(
      page.locator('.monitor-order-card').filter({ hasText: wholesaleOrderId }),
    ).toContainText('ส่งแล้ว')

    await visit('/orders/daily', 'ออเดอร์ประจำวัน')
    await expect(page.getByRole('button', { name: 'ยกเลิกบิล' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'รับชำระ AR' })).toHaveCount(0)
    await page.getByRole('button', { name: 'โยกส้ม' }).click()
    await expect(page).toHaveURL(new RegExp(`/orders/transfer\\?source=${wholesaleOrderId}$`))
    await expect(page.getByLabel('บิลต้นทาง')).toHaveValue(wholesaleOrderId)

    await visit('/monitor/packing', 'สรุปยอดแพ็คประจำวัน')
    for (const channel of baseChannels) {
      await expect(page.getByText(channel, { exact: true })).toBeVisible()
    }
    await visit('/warehouse/stock', 'ภาพรวมสต็อก')
    await expect(page.getByRole('button', { name: 'รับคืน' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'ปรับยอดสต็อก' })).toHaveCount(0)

    await visit('/orders/transfer', 'โยกส้มระหว่างบิล')
    await page.getByLabel('บิลต้นทาง').selectOption(hiaSeedOrderId)
    await page.getByLabel('น้ำหนักส้มที่โยก (กก.)').fill('10')
    await page.getByRole('radio', { name: 'สาขาร้านราดหน้า' }).check()
    await page.getByRole('button', { name: 'บันทึกการโยก' }).click()
    await expect(page.locator('.orders-success')).toContainText('โยกส้ม 10 กก.')

    await page.goto(`${baseURL}/orders/archive`)
    await expect(page).toHaveURL(/\/monitor\/tv$/)

    await logout()
    await login('admin')

    const beforeReceiving = await getFarmData()
    await visit('/warehouse/receiving', 'รับส้มเข้าคลัง')
    for (const [grade, quantity] of Object.entries({
      '3': 100,
      '4': 120,
      '5': 150,
      '6': 100,
      juicing: 30,
    })) {
      const label = grade === 'juicing' ? 'ส้มคั้น' : `เบอร์ ${grade}`
      await page.getByLabel(`จำนวนรับ ${label}`).fill(String(quantity))
    }
    await page.getByLabel('ตะกร้าที่ติดมากับรถสวน (ใบ)').fill('10')
    await page.getByRole('button', { name: 'บันทึกรับส้มเข้าคลัง' }).click()
    await expect(page.locator('.erp-success')).toContainText('รับส้มเข้า LOT-')
    orchardReceivingRecord = (await getFarmData()).stockLots.at(-1)
    expect(orchardReceivingRecord.receivedKg).toBe(500)
    expect(orchardReceivingRecord.source).toBe('สวนเราเอง')
    expect((await getFarmData()).payables).toHaveLength(1)

    await visit('/warehouse/stock', 'ภาพรวมสต็อก')
    let data = await getFarmData()
    const totalStockBefore = Object.values(beforeReceiving.orangeKgStock)
      .reduce((sum, quantity) => sum + quantity, 0)
    const totalStockAfter = Object.values(data.orangeKgStock)
      .reduce((sum, quantity) => sum + quantity, 0)
    expect(totalStockAfter).toBe(totalStockBefore + 500)
    expect(data.baskets.find((basket) => basket.customerId === 'ORCHARD-TRUCK')
      .quantityOutstanding).toBe(28)

    const hiaBasketRow = page.getByRole('row').filter({ hasText: wholesaleOrderId })
    await hiaBasketRow.getByLabel('จำนวนตะกร้าคืนจาก เฮียตี๋ ค้าส่งผลไม้').fill('5')
    await hiaBasketRow.getByRole('button', { name: 'รับคืน' }).click()
    data = await getFarmData()
    expect(data.baskets.find((basket) => basket.customerId === 'CUS-001')
      .quantityOutstanding).toBe(12)

    await visit('/warehouse/outbound', 'ส่งออกและคืนตะกร้า')
    await page.getByLabel('จำนวนที่ส่งคืน (ใบ)').fill('10')
    await page.getByRole('button', { name: 'ยืนยันส่งตะกร้าคืนสวน' }).click()
    await expect(page.locator('.erp-success')).toContainText('ส่งตะกร้าคืนสวน 10 ใบ')
    expect((await getFarmData()).baskets.find((basket) => basket.customerId === 'ORCHARD-TRUCK')
      .quantityOutstanding).toBe(18)

    await visit('/warehouse/audit', 'ตรวจนับสต็อก')
    await page.getByLabel('รายการ').selectOption('4')
    const systemQuantity = Number(
      (await page.locator('.erp-form input[readonly]').inputValue()).split(' ')[0],
    )
    await page.getByLabel('ยอดนับจริง').fill(String(systemQuantity + 2))
    await expect(page.getByText('+2 กก.', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'บันทึกผลตรวจนับ' }).click()
    await expect(page.locator('.erp-success')).toContainText('บันทึกผลตรวจนับ')
    await expect(page.getByRole('row').filter({ hasText: 'ส้มเบอร์ 4' }))
      .toContainText('+2')
  })

  test('Finance: handles AR, confirms external-only AP, refunds a cancelled bill, and reconciles revenue/COGS/profit', async () => {
    await logout()
    await login('admin')

    await visit('/finance/apar', 'ลูกหนี้และเจ้าหนี้')
    await expect(page.getByText('บิลเครดิตค้างชำระ')).toBeVisible()
    const arRow = page.getByRole('row').filter({ hasText: wholesaleOrderId })
    await expect(arRow).toContainText('2,880.00 บาท')
    await arRow.getByRole('button', { name: '+3 วัน' }).click()
    await expect(page.locator('.erp-success')).toContainText('เลื่อนนัดชำระ')
    await arRow.getByRole('button', { name: 'รับเงิน / ปิดบิล' }).click()
    await expect(page.locator('.erp-success')).toContainText('ปิดยอดแล้ว')
    await expect(page.getByRole('row').filter({ hasText: wholesaleOrderId })).toHaveCount(0)

    await visit('/orders/daily', 'ออเดอร์ประจำวัน')
    const paidArOrderRow = page.getByRole('row').filter({ hasText: wholesaleOrderId })
    await paidArOrderRow.getByRole('button', { name: 'แก้ไขบิล' }).click()
    const paidArEditDialog = page.getByRole('dialog')
    await expect(paidArEditDialog.getByText(/รับชำระแล้ว/)).toBeVisible()
    await expect(paidArEditDialog.getByLabel('จำนวนสินค้าแถว 1')).toHaveCount(0)
    await paidArEditDialog.getByRole('button', { name: 'ปิด' }).click()

    await visit('/finance/apar', 'ลูกหนี้และเจ้าหนี้')
    await page.getByRole('tab', { name: 'เจ้าหนี้ (AP)' }).click()
    const apRows = page.locator('.erp-table tbody tr')
    await expect(apRows).toHaveCount(1)
    await expect(apRows.first()).toContainText('แผงเฮียชัย ตลาดมโนราห์')
    await expect(apRows.first()).not.toContainText('สวนเราเอง')

    await page.getByRole('tab', { name: /คืนเงิน/ }).click()
    const refundRow = page.getByRole('row').filter({ hasText: 'เจ๊หงส์ ส้มสด' })
    await expect(refundRow).toContainText('760.00 บาท')
    page.once('dialog', (dialog) => dialog.accept())
    await refundRow.getByRole('button', { name: 'บันทึกจ่ายเงินคืนลูกค้า' }).click()
    await expect(page.locator('.erp-success')).toContainText('บันทึกจ่ายเงินคืน')

    await visit('/finance/sales', 'วิเคราะห์ยอดขาย')
    const data = await getFarmData()
    const month = futureDateKey(0).slice(0, 7)
    const includedOrders = data.orders.filter(
      (order) =>
        order.date?.startsWith(month) &&
        !order.transferOrder &&
        (!order.preOrder || order.allocated) &&
        order.status !== 'cancelled',
    )
    const revenue = includedOrders.reduce(
      (sum, order) => sum + getCashBasisRevenue(order, data.claims),
      0,
    )
    const cogs = includedOrders.reduce(
      (sum, order) =>
        sum +
        Number(order.costOfGoods || 0) +
        Number(order.boxCostOfGoods || 0),
      0,
    )
    const profit = revenue - cogs
    const metricCards = page.locator('.erp-grid .erp-card')
    await expect(metricCards.filter({ hasText: 'ยอดขายรวม' }))
      .toContainText(`${formatCurrency(revenue)} บาท`)
    await expect(metricCards.filter({ hasText: 'ต้นทุนจริงตามล็อต FIFO' }))
      .toContainText(`${formatCurrency(cogs)} บาท`)
    await expect(metricCards.filter({ hasText: 'กำไรขั้นต้น' }))
      .toContainText(`${formatCurrency(profit)} บาท`)
    await expect(metricCards.filter({ hasText: 'บิลในช่วงรายงาน' }))
      .toContainText(`${includedOrders.length} บิล`)
    await expect(page.getByRole('row').filter({ hasText: 'ร้านราดหน้าป้าภา สาขา 1' }))
      .toBeVisible()

    const channelRevenue = Object.fromEntries(
      baseChannels.map((channel) => [
        channel,
        includedOrders
          .filter((order) => order.channel === channel)
          .reduce(
            (sum, order) => sum + getCashBasisRevenue(order, data.claims),
            0,
          ),
      ]),
    )
    finalMetrics = {
      revenue,
      cogs,
      profit,
      orderCount: includedOrders.length,
      channelRevenue,
      remainingOrangeKg: data.orangeKgStock,
      remainingBoxes: data.boxStock,
      basketDebt: data.baskets.reduce(
        (sum, basket) => sum + Number(basket.quantityOutstanding || 0),
        0,
      ),
      payableCount: data.payables.filter((payable) => !payable.paid).length,
      refundHistoryCount: data.refundHistory.length,
      claimCount: data.claims.length,
      auditCount: data.auditLogs.length,
    }
    console.log('[FULL-SYSTEM E2E METRICS]', JSON.stringify(finalMetrics))
  })
})
