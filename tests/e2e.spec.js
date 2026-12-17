import { expect, test } from '@playwright/test'

const roles = {
  admin: 'role: admin',
  bank: 'role: admin',
  warawut: 'role: admin',
  order_taker: 'role: order_taker',
  staff: 'role: staff',
}

const roleByUsername = {
  admin: 'admin',
  bank: 'admin',
  warawut: 'admin',
  order_taker: 'order_taker',
  staff: 'staff',
}

const displayNames = {
  admin: 'Admin Display',
  bank: 'Bank Owner Display',
  warawut: 'วราวุธ เจ้าของ',
  order_taker: 'Order Taker Display',
  staff: 'Staff Display',
}

async function mockBackend(page, {
  delaySession = false,
  delayCustomerStateSaveMs = 0,
  customerState = {},
  customerStateAfterConflict = null,
  keepWebSocketOpen = false,
  userDisplayNames = displayNames,
} = {}) {
  const savedSnapshots = []
  const updatedUsers = []
  let currentCustomerState = customerState
  let conflictReturned = false
  let realtimeSocket = null
  let realtimeConnections = 0
  let customerStateSaveStarted = false
  let fullCustomerStateReads = 0
  let customerStateRevisionChecks = 0
  let customerSnapshotExists = true
  const users = [
    { id: 'USR-admin', username: 'admin', displayName: 'Admin Display', role: 'admin', active: true },
    { id: 'USR-bank', username: 'bank', displayName: 'Bank Owner Display', role: 'admin', active: true },
    { id: 'USR-order', username: 'order_taker', displayName: 'Order Taker Display', role: 'order_taker', active: true },
    { id: 'USR-staff', username: 'staff', displayName: 'Staff Display', role: 'staff', active: true },
  ]
  let revision = 1
  let farmRevision = 1

  await page.addInitScript(() => {
    localStorage.clear()
    sessionStorage.clear()
  })

  await page.context().routeWebSocket('ws://127.0.0.1:4173/api/events', (socket) => {
    realtimeConnections += 1
    if (keepWebSocketOpen) {
      realtimeSocket = socket
    } else {
      socket.close()
    }
  })

  await page.route('**/api/auth/session', async (route) => {
    if (delaySession) {
      await new Promise((resolve) => setTimeout(resolve, 13_000))
      try {
        await route.fulfill({ status: 401, body: '' })
      } catch {
        // The app's 12-second request timeout may already have aborted this route.
      }
      return
    }

    const cookie = route.request().headers().cookie || ''
    const session = cookie.match(/orange-farm-e2e-role=(admin|order_taker|staff)\.([^;]+)/)
    const role = session?.[1]
    if (!role) {
      await route.fulfill({ status: 401, body: '' })
      return
    }

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        role,
        username: session[2],
        displayName: userDisplayNames[session[2]] || session[2],
      }),
    })
  })

  await page.route('**/api/auth/login', async (route) => {
    const credentials = route.request().postDataJSON()
    const role = roleByUsername[credentials.username]
    if (!role || credentials.password !== 'e2e-password') {
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' }),
      })
      return
    }

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: {
        'Set-Cookie': `orange-farm-e2e-role=${role}.${credentials.username}; Path=/; SameSite=Lax`,
      },
      body: JSON.stringify({
        role,
        username: credentials.username,
        displayName: userDisplayNames[credentials.username],
      }),
    })
  })

  await page.route('**/api/auth/logout', async (route) => {
    await route.fulfill({
      status: 204,
      headers: { 'Set-Cookie': 'orange-farm-e2e-role=; Path=/; Max-Age=0; SameSite=Lax' },
      body: '',
    })
  })

  await page.route('**/api/users**', async (route) => {
    if (route.request().method() === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(users),
      })
      return
    }

    const body = route.request().postDataJSON()
    const userId = new URL(route.request().url()).pathname.split('/').pop()
    updatedUsers.push({ id: userId, body })
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(users.find((user) => user.id === userId)),
    })
  })

  await page.route('**/api/customer-state/revision', async (route) => {
    customerStateRevisionChecks += 1
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        revision,
        farmRevision,
        snapshotExists: customerSnapshotExists,
      }),
    })
  })

  await page.route('**/api/customer-state', async (route) => {
    if (route.request().method() === 'GET') {
      fullCustomerStateReads += 1
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          revision,
          farmRevision,
          data: currentCustomerState,
          snapshotExists: customerSnapshotExists,
        }),
      })
      return
    }

    const payload = route.request().postDataJSON()
    customerStateSaveStarted = true
    if (delayCustomerStateSaveMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, delayCustomerStateSaveMs))
    }
    if (customerStateAfterConflict && !conflictReturned) {
      conflictReturned = true
      currentCustomerState = customerStateAfterConflict
      revision += 1
      farmRevision += 1
      await route.fulfill({
        status: 409,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'ข้อมูลถูกแก้ไขจากเครื่องอื่นแล้ว' }),
      })
      return
    }

    savedSnapshots.push(payload.data)
    currentCustomerState = payload.data
    revision += 1
    farmRevision += 1
    customerSnapshotExists = true
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ revision, farmRevision, data: payload.data }),
    })
  })

  return {
    savedSnapshots,
    updatedUsers,
    fullCustomerStateReads: () => fullCustomerStateReads,
    customerStateRevisionChecks: () => customerStateRevisionChecks,
    customerRevision: () => revision,
    realtimeConnections: () => realtimeConnections,
    disconnectRealtime() {
      if (!realtimeSocket) throw new Error('Realtime WebSocket is not connected')
      realtimeSocket.close()
    },
    publishStateUpdate(data, nextRevision) {
      currentCustomerState = data
      revision = nextRevision
      farmRevision = Math.max(farmRevision + 1, nextRevision)
      if (!realtimeSocket) throw new Error('Realtime WebSocket is not connected')
      realtimeSocket.send(JSON.stringify({ type: 'STATE_UPDATED', revision }))
    },
    publishFarmStateUpdate() {
      farmRevision += 1
      if (!realtimeSocket) throw new Error('Realtime WebSocket is not connected')
      realtimeSocket.send(JSON.stringify({ type: 'STATE_UPDATED', revision: farmRevision }))
    },
    isRealtimeConnected: () => Boolean(realtimeSocket),
    isCustomerStateSaveStarted: () => customerStateSaveStarted,
  }
}

async function login(page, username) {
  await page.locator('#login-username').fill(username)
  await page.locator('#login-password').fill('e2e-password')
  await page.locator('#login-form button[type="submit"]').click()
  await expect(page.locator('#login-overlay')).toBeHidden()
  await expect(page.locator('#current-user-role')).toContainText(roles[username])
  await page.waitForFunction(() => window.__appInitDone === true)
}

async function logout(page) {
  await page.locator('button[onclick="promptLogoutModal()"]').click()
  const modal = page.locator('#modal-logout-confirm')
  await expect(modal).toBeVisible()
  await modal.getByRole('button', { name: 'ออกจากระบบ', exact: true }).click()
  await expect(page.locator('#login-overlay')).toBeVisible()
}

test.describe('Orange Farm active HTML app E2E', () => {
  test('uses the authenticated display name for the active operator', async ({ page }) => {
    await mockBackend(page)
    await page.goto('/')
    await login(page, 'admin')

    await expect(page.locator('#current-user-name')).toHaveText('Admin Display')
    await expect(page.locator('#current-taker-badge')).toHaveText('Admin Display')
    await expect(page.locator('#order-creator-username')).toHaveText('Admin Display')
    await expect(page.locator('#current-user-role')).toContainText('role: admin')

    const responsibilityFields = [
      '#page-transfer-by',
      '#modal-transfer-by',
      '#lot-receive-by',
      '#outbound-by-input',
      '#audit-operator-input',
      '#restock-operator-input',
      '#edit-lot-by',
    ]
    for (const selector of responsibilityFields) {
      await expect(page.locator(selector)).toHaveValue('Admin Display')
      await expect(page.locator(selector)).toHaveAttribute('readonly', '')
    }

    await expect(page.locator('[data-authenticated-role]')).toHaveCount(responsibilityFields.length)
    await expect(page.locator('[data-authenticated-role]').first()).toHaveText('role: admin')
    await expect(page.locator('[data-scale-btn]')).toHaveCount(0)
    await expect(page.getByText('เพิ่มรายชื่อ', { exact: false })).toHaveCount(0)
    await expect(page.locator('#current-user-name')).toBeVisible()
    await expect(page.locator('#current-user-role')).toBeVisible()
    await expect(page.locator('#btn-header-add-normal-order')).toHaveCount(0)
    await expect(page.locator('#btn-header-add-credit-order')).toHaveCount(0)
    await expect(page.locator('#btn-header-add-preorder')).toHaveCount(0)

    await logout(page)
    await expect(page.locator('#current-user-name')).toHaveText('-')
    await expect(page.locator('#audit-operator-input')).toHaveValue('')
    await expect(page.locator('[data-authenticated-role]').first()).toHaveText('role: -')
  })

  test('falls back to the authenticated username when no display name is configured', async ({ page }) => {
    await mockBackend(page, { userDisplayNames: { ...displayNames, admin: '' } })
    await page.goto('/')
    await login(page, 'admin')

    await expect(page.locator('#current-user-name')).toHaveText('admin')
    await expect(page.locator('#current-user-role')).toContainText('role: admin')
    await expect(page.locator('#audit-operator-input')).toHaveValue('admin')
  })

  test('restricts the system reset to the bank admin account', async ({ page }) => {
    await mockBackend(page)
    await page.goto('/')
    await login(page, 'admin')
    await page.evaluate(() => window.switchView('settings'))

    const resetButton = page.locator('#btn-reset-all-data')
    const confirmModal = page.locator('#modal-confirm')
    await expect(resetButton).toBeHidden()
    await resetButton.evaluate((button) => button.click())
    await expect(confirmModal).toBeHidden()

    await logout(page)
    await login(page, 'bank')
    await page.evaluate(() => window.switchView('settings'))
    await expect(resetButton).toBeVisible()
    await resetButton.click()
    await expect(confirmModal).toBeVisible()
    await confirmModal.getByRole('button', { name: 'ยกเลิก' }).click()
  })

  test('receives basket stock without basket cost or a payable option', async ({ page }) => {
    await mockBackend(page)
    await page.goto('/')
    await login(page, 'admin')
    await page.evaluate(() => window.switchView('receiving'))

    await page.locator('#lot-receive-cat').selectOption('basket')
    await expect(page.locator('#lot-ap-credit-section')).toBeHidden()
    await expect(page.locator('#lot-multi-items-container input[id^="lot-cost-"]')).toHaveCount(0)
    await expect(page.locator('#btn-basket-source-buy')).toContainText('2. รับเข้าตะกร้า')
    await expect(page.locator('#btn-basket-source-buy')).toContainText('รับจากสวน')

    await page.locator('#btn-basket-source-buy').click()
    await expect(page.locator('#lot-basket-supplier-name')).toHaveValue('รับตะกร้ามาพร้อมส้มจากสวน')
    await expect(
      page.locator('#lot-basket-source-section button').filter({ hasText: '+ รับเข้ามาพร้อมส้ม' }),
    ).toBeVisible()
  })

  test('shows past and future orders when the all-dates filter is selected', async ({ page }) => {
    const dateAtOffset = (offset) => {
      const date = new Date()
      date.setDate(date.getDate() + offset)
      return [
        date.getFullYear(),
        String(date.getMonth() + 1).padStart(2, '0'),
        String(date.getDate()).padStart(2, '0'),
      ].join('-')
    }

    await mockBackend(page, {
      customerState: {
        orders: [-3, 0, 1].map((offset, index) => ({
          id: `E2E-DATE-${offset}`,
          orderNo: `ORD-E2E-${offset}`,
          queueNo: index + 1,
          channel: 'general',
          orderTaker: 'admin',
          customerName: `Date Filter Order ${offset}`,
          phone: '-',
          deliveryDate: dateAtOffset(offset),
          items: [],
          status: 'packing',
        })),
      },
    })
    await page.goto('/')
    await login(page, 'admin')
    await page.evaluate(() => window.switchView('admin'))

    const rows = page.locator('#admin-orders-table-body tr')
    await expect(rows).toHaveCount(1)
    await expect(rows.first()).toContainText('Date Filter Order 0')

    await page.locator('#admin-upcoming-date-tabs [data-order-date-tab="all"]').click()
    await expect(rows).toHaveCount(3)
    await expect(rows.nth(0)).toContainText('ORD-E2E--3')
    await expect(rows.nth(2)).toContainText('ORD-E2E-1')
  })

  test('prints only selected order labels from the active daily filters', async ({ page }) => {
    const today = new Date()
    const deliveryDate = [
      today.getFullYear(),
      String(today.getMonth() + 1).padStart(2, '0'),
      String(today.getDate()).padStart(2, '0'),
    ].join('-')

    await mockBackend(page, {
      customerState: {
        orders: [1, 2].map((queueNo) => ({
          id: `E2E-LABEL-${queueNo}`,
          orderNo: `ORD-E2E-LABEL-${queueNo}`,
          queueNo,
          channel: 'general',
          orderTaker: 'admin',
          customerName: `Label Customer ${queueNo}`,
          phone: '0812345678',
          address: 'E2E label address',
          shippingMethod: 'มารับเอง',
          deliveryDate,
          items: [],
          status: 'packing',
        })),
      },
    })
    await page.goto('/')
    await login(page, 'admin')
    await page.evaluate(() => {
      window.print = () => {}
      window.switchView('admin')
    })

    await page.locator('#btn-select-print-labels').click()
    const selectionModal = page.locator('#modal-select-print-labels')
    await expect(selectionModal).toBeVisible()
    const orderCheckboxes = selectionModal.locator('input[data-print-order-id]')
    await expect(orderCheckboxes).toHaveCount(2)
    await orderCheckboxes.nth(1).check()
    await expect(page.locator('#selected-print-label-count')).toHaveText('1')
    await selectionModal.locator('#btn-print-selected-order-labels').click()

    await expect(selectionModal).toBeHidden()
    const printedOrderLabels = page.locator('#print-receipt-sheet .print-label-page .print-label-order-no')
    await expect(printedOrderLabels).toHaveCount(1)
    await expect(printedOrderLabels).toHaveText('#E2E-LABEL-2 (คิว #2)')

    await page.locator('#btn-print-all-order-labels').click()
    await expect(printedOrderLabels).toHaveCount(2)
  })

  test('prints the fixed payment account above order notes on customer invoices', async ({ page }) => {
    await mockBackend(page, {
      customerState: {
        orders: [{
          id: 'E2E-PAYMENT-ACCOUNT',
          orderNo: 'ORD-E2E-PAYMENT-ACCOUNT',
          queueNo: 1,
          channel: 'general',
          orderTaker: 'admin',
          customerName: 'Invoice Test Customer',
          phone: '0812345678',
          address: 'E2E invoice address',
          deliveryDate: new Date().toISOString().slice(0, 10),
          items: [],
          notes: 'หมายเหตุทดสอบ',
          status: 'packing',
        }],
      },
    })
    await page.goto('/')
    await login(page, 'admin')
    await page.evaluate(() => {
      window.print = () => {}
      window.openInvoiceModal('E2E-PAYMENT-ACCOUNT')
    })

    const bankInfo = page.locator('#modal-invoice #inv-payment-bank-box')
    await expect(bankInfo).toBeVisible()
    await expect(bankInfo).toContainText('ธนาคารกสิกรไทย • 242-8-86918-9')
    await expect(bankInfo).toContainText('ชื่อบัญชี: กัลยกร อาวรณ์')
    await expect(bankInfo).toContainText('โอนเงินเข้าบัญชีนี้เท่านั้น')
    await expect(page.locator('#inv-order-notes')).toHaveText('หมายเหตุทดสอบ')

    await page.evaluate(() => window.executePrintInvoice())
    await expect(page.locator('#print-receipt-sheet #inv-payment-bank-box')).toContainText('242-8-86918-9')

    await page.evaluate(() => window.openInvoiceModal({
      id: 'E2E-AP-INVOICE',
      orderNo: 'AP-E2E',
      isApInvoice: true,
      customerName: 'E2E Supplier',
      items: [],
      discountAmount: 0,
      shippingCost: 0,
    }))
    await expect(bankInfo).toBeHidden()
  })

  test('tracks packing, shipping, and reverted statuses as red edit audit entries with the operator', async ({ page }) => {
    const today = new Date()
    const deliveryDate = [
      today.getFullYear(),
      String(today.getMonth() + 1).padStart(2, '0'),
      String(today.getDate()).padStart(2, '0'),
    ].join('-')

    await mockBackend(page, {
      customerState: {
        auditLogs: [],
        orders: [
          {
            id: 'E2E-REVERT',
            orderNo: 'ORD-E2E-REVERT',
            queueNo: 1,
            channel: 'general',
            orderTaker: 'admin',
            customerName: 'Reverted status order',
            deliveryDate,
            items: [],
            status: 'shipped',
          },
          {
            id: 'E2E-BATCH',
            orderNo: 'ORD-E2E-BATCH',
            queueNo: 2,
            channel: 'general',
            orderTaker: 'admin',
            customerName: 'Batch completed order',
            deliveryDate,
            items: [],
            status: 'packing',
          },
          {
            id: 'E2E-READY-REVERT',
            orderNo: 'ORD-E2E-READY-REVERT',
            queueNo: 3,
            channel: 'general',
            orderTaker: 'admin',
            customerName: 'Ready status order',
            deliveryDate,
            items: [],
            status: 'ready',
            completedAtDate: deliveryDate,
          },
        ],
      },
    })
    await page.goto('/')
    await login(page, 'admin')

    await page.evaluate(() => window.updateOrderStatus('E2E-REVERT', 'ready'))
    await page.locator('#confirm-modal-ok-btn').click()
    await page.evaluate(() => window.updateOrderStatus('E2E-READY-REVERT', 'packing'))
    await page.locator('#confirm-modal-ok-btn').click()
    await page.evaluate(() => window.completeAllChannelOrdersOnTv('general'))
    await page.locator('#confirm-modal-ok-btn').click()
    await page.evaluate(() => window.shipAllReadyOrdersOnTv())
    await page.locator('#confirm-modal-ok-btn').click()

    await page.evaluate(() => window.switchView('audit'))
    await page.locator('#audit-filter-type').selectOption('order_edit')

    const auditBody = page.locator('#audit-log-table-body')
    await expect(auditBody.locator('tr')).toHaveCount(4)
    await expect(auditBody).toContainText('Edit / แก้ไขออเดอร์')
    await expect(auditBody).toContainText('Admin Display')
    await expect(auditBody).toContainText('ย้อนสถานะจัดส่งแล้วกลับเป็นจัดเสร็จรอส่ง')
    await expect(auditBody).toContainText('ดึงออเดอร์กลับไปกำลังจัด')
    await expect(auditBody).not.toContainText('Audit ตรวจนับ')
  })

  test('retries a status change after a concurrent device update without losing either change', async ({ page }) => {
    const order = {
      id: 'E2E-CONCURRENT-STATUS',
      orderNo: 'ORD-E2E-CONCURRENT-STATUS',
      queueNo: 1,
      channel: 'general',
      orderTaker: 'admin',
      customerName: 'Concurrent Status Order',
      deliveryDate: new Date().toISOString().slice(0, 10),
      items: [],
      status: 'packing',
    }
    const { savedSnapshots } = await mockBackend(page, {
      customerState: { orders: [order], auditLogs: [] },
      customerStateAfterConflict: {
        orders: [{ ...order, customerAddress: 'Updated on another device' }],
        auditLogs: [],
      },
    })
    await page.goto('/')
    await login(page, 'admin')

    await page.evaluate(() => window.updateOrderStatus('E2E-CONCURRENT-STATUS', 'ready'))
    await expect.poll(() => savedSnapshots.length).toBe(1)
    expect(savedSnapshots[0].orders[0].status).toBe('ready')
    expect(savedSnapshots[0].orders[0].customerAddress).toBe('Updated on another device')
    expect(savedSnapshots[0].auditLogs.some((entry) => entry.itemId === order.id)).toBe(true)
  })

  test('queues a second status change while the first save is in flight', async ({ page }) => {
    const order = {
      id: 'E2E-QUEUED-STATUS',
      orderNo: 'ORD-E2E-QUEUED-STATUS',
      queueNo: 1,
      channel: 'general',
      orderTaker: 'admin',
      customerName: 'Queued Status Order',
      deliveryDate: new Date().toISOString().slice(0, 10),
      items: [],
      status: 'packing',
    }
    const { savedSnapshots, isCustomerStateSaveStarted } = await mockBackend(page, {
      customerState: { orders: [order], auditLogs: [] },
      delayCustomerStateSaveMs: 800,
    })
    await page.goto('/')
    await login(page, 'admin')

    await page.evaluate(() => window.updateOrderStatus('E2E-QUEUED-STATUS', 'ready'))
    await expect.poll(isCustomerStateSaveStarted).toBe(true)
    await page.evaluate(() => window.updateOrderStatus('E2E-QUEUED-STATUS', 'shipped'))

    await expect.poll(() => savedSnapshots.length).toBe(2)
    expect(savedSnapshots.map((snapshot) => snapshot.orders[0].status)).toEqual(['ready', 'shipped'])
  })

  test('refreshes order status immediately when the backend emits a realtime update', async ({ page }) => {
    const deliveryDate = new Date().toISOString().slice(0, 10)
    const order = {
      id: 'E2E-REALTIME-STATUS',
      orderNo: 'ORD-E2E-REALTIME-STATUS',
      queueNo: 1,
      channel: 'general',
      orderTaker: 'admin',
      customerName: 'Realtime Status Order',
      deliveryDate,
      items: [],
      status: 'packing',
    }
    const realtime = await mockBackend(page, {
      customerState: { orders: [order], auditLogs: [] },
      keepWebSocketOpen: true,
    })
    await page.goto('/')
    await login(page, 'admin')
    await expect.poll(realtime.isRealtimeConnected).toBe(true)
    await expect.poll(realtime.fullCustomerStateReads).toBe(1)
    await expect.poll(realtime.customerStateRevisionChecks).toBeGreaterThan(0)
    await page.evaluate(() => window.switchView('admin'))
    await page.locator('#admin-upcoming-date-tabs [data-order-date-tab="all"]').click()

    const orderRow = page.locator('#admin-orders-table-body tr').filter({ hasText: order.orderNo })
    await expect(orderRow).toContainText('กำลังจัด')
    realtime.publishStateUpdate({
      orders: [{ ...order, status: 'shipped' }],
      auditLogs: [],
    }, 2)
    await expect(orderRow).toContainText('จัดส่งแล้ว')
    await expect.poll(realtime.fullCustomerStateReads).toBe(2)
  })

  test('uses revision checks instead of reloading an unchanged snapshot during fallback polling', async ({ page }) => {
    const realtime = await mockBackend(page, {
      customerState: { orders: [], auditLogs: [] },
    })
    await page.goto('/')
    await login(page, 'admin')

    await expect.poll(realtime.fullCustomerStateReads).toBe(1)
    await expect.poll(realtime.customerStateRevisionChecks, { timeout: 8000 }).toBeGreaterThan(0)
    expect(realtime.fullCustomerStateReads()).toBe(1)
  })

  test('pauses fallback polling while hidden and checks revisions when visible again', async ({ page }) => {
    const realtime = await mockBackend(page, {
      customerState: { orders: [], auditLogs: [] },
    })
    await page.goto('/')
    await login(page, 'admin')
    await expect.poll(realtime.customerStateRevisionChecks, { timeout: 8000 }).toBeGreaterThan(0)

    const checksBeforeHide = realtime.customerStateRevisionChecks()
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: true })
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await page.waitForTimeout(6000)
    expect(realtime.customerStateRevisionChecks()).toBe(checksBeforeHide)

    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: false })
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await expect.poll(realtime.customerStateRevisionChecks).toBeGreaterThan(checksBeforeHide)
    expect(realtime.fullCustomerStateReads()).toBe(1)
  })

  test('reconnects the WebSocket and continues syncing updates', async ({ page }) => {
    const order = {
      id: 'E2E-RECONNECT-STATUS',
      orderNo: 'ORD-E2E-RECONNECT-STATUS',
      queueNo: 1,
      channel: 'general',
      orderTaker: 'admin',
      customerName: 'Reconnect Status Order',
      deliveryDate: new Date().toISOString().slice(0, 10),
      items: [],
      status: 'packing',
    }
    const realtime = await mockBackend(page, {
      customerState: { orders: [order], auditLogs: [] },
      keepWebSocketOpen: true,
    })
    await page.goto('/')
    await login(page, 'admin')
    await expect.poll(realtime.isRealtimeConnected).toBe(true)
    await expect.poll(realtime.fullCustomerStateReads).toBe(1)

    const previousConnections = realtime.realtimeConnections()
    realtime.disconnectRealtime()
    await expect.poll(realtime.realtimeConnections, { timeout: 8000 }).toBeGreaterThan(previousConnections)
    realtime.publishStateUpdate({
      orders: [{ ...order, status: 'shipped' }],
      auditLogs: [],
    }, 2)

    await expect.poll(realtime.fullCustomerStateReads).toBe(2)
  })

  test('refreshes customer state when the ERP revision changes independently', async ({ page }) => {
    const realtime = await mockBackend(page, {
      customerState: { orders: [], auditLogs: [] },
      keepWebSocketOpen: true,
    })
    await page.goto('/')
    await login(page, 'admin')
    await expect.poll(realtime.isRealtimeConnected).toBe(true)
    await expect.poll(realtime.fullCustomerStateReads).toBe(1)

    realtime.publishFarmStateUpdate()

    await expect.poll(realtime.fullCustomerStateReads).toBe(2)
    expect(realtime.customerRevision()).toBe(1)
  })

  test('keeps dense monitor queues readable and scrollable without auto-zoom', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    const today = new Date()
    const deliveryDate = [
      today.getFullYear(),
      String(today.getMonth() + 1).padStart(2, '0'),
      String(today.getDate()).padStart(2, '0'),
    ].join('-')

    await mockBackend(page, {
      customerState: {
        orders: Array.from({ length: 120 }, (_, index) => ({
          id: `E2E-DENSE-${index}`,
          orderNo: `ORD-DENSE-${index}`,
          queueNo: index + 1,
          channel: 'general',
          orderTaker: 'admin',
          customerName: `Dense queue ${index}`,
          deliveryDate,
          items: [{ label: `Orange item ${index}`, qty: 1, unit: 'กล่อง' }],
          status: 'packing',
        })),
      },
    })
    await page.goto('/')
    await login(page, 'admin')

    const packingQueue = page.locator('#tv-queue-packing')
    await expect(packingQueue.locator('.channel-cards-holder > div')).toHaveCount(120)
    await expect.poll(() => packingQueue.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true)
    await expect.poll(() => packingQueue.evaluate((el) => getComputedStyle(el).overflowY)).toBe('auto')
    await expect.poll(() => packingQueue.locator('.tv-zoom-stage').evaluate((el) => el.style.zoom)).toBe('')

    await page.evaluate(() => window.renderTVMonitor())
    await expect(packingQueue.locator('.channel-cards-holder > div')).toHaveCount(120)
    await expect.poll(() => packingQueue.locator('.tv-zoom-stage').evaluate((el) => el.style.zoom)).toBe('')

    await page.evaluate(() => window.switchView('packing'))
    const packingItems = page.locator('.packing-channel-inner-fit')
    await expect(packingItems).toHaveCount(1)
    await expect.poll(() => packingItems.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true)
    await expect.poll(() => packingItems.locator('.packing-channel-zoom-target').evaluate((el) => el.style.zoom)).toBe('')
  })

  test('removes chat auto-fill and attributes orders to the logged-in username', async ({ page }) => {
    await mockBackend(page)
    await page.goto('/')
    await login(page, 'warawut')

    await page.evaluate(() => window.openAddOrderModal('general'))
    await expect(page.locator('#order-creator-username')).toHaveText('วราวุธ เจ้าของ')
    await expect(page.locator('#current-taker-badge')).toHaveText('วราวุธ เจ้าของ')
    await expect(page.locator('#gen-chat-paste-body')).toHaveCount(0)
    await expect(page.getByText('ลองข้อความตัวอย่าง')).toHaveCount(0)
    await expect(page.evaluate(() => window.getOrderCreatorUsername())).resolves.toBe('warawut')
    await expect(page.evaluate(() => window.getOrderCreatorDisplayName())).resolves.toBe('วราวุธ เจ้าของ')
  })

  test('labels order quantity controls and adjusts quantities without saving', async ({ page }) => {
    const { savedSnapshots } = await mockBackend(page)
    await page.goto('/')
    await login(page, 'admin')
    await page.evaluate(() => window.openAddOrderModal('general'))

    const orderModal = page.locator('#modal-add-order')
    const quantity = orderModal.locator('#gen-addon-boxes-grid input[data-role="qty"]').first()
    await expect(quantity).toBeVisible()
    await expect(quantity).toHaveAttribute('aria-label', /^จำนวน .+ \(กล่อง\)$/)
    await expect(quantity).toHaveValue('0')

    const productCard = quantity.locator('xpath=ancestor::div[@data-pos-card="1"]')
    await productCard.getByRole('button', { name: /^เพิ่มจำนวน / }).click()
    await expect(quantity).toHaveValue('1')
    await productCard.getByRole('button', { name: /^ลดจำนวน / }).click()
    await expect(quantity).toHaveValue('0')
    await expect(page.locator('#order-modal-live-summary')).toContainText('ยังไม่ได้ระบุจำนวนสินค้า')
    expect(savedSnapshots).toHaveLength(0)
  })

  test('discards an unsaved edit before returning to order intake', async ({ page }) => {
    await mockBackend(page, {
      customerState: {
        orders: [{
          id: 'E2E-CANCEL-EDIT',
          orderNo: 'ORD-E2E-CANCEL-EDIT',
          queueNo: 1,
          channel: 'general',
          orderTaker: 'admin',
          customerName: 'Cancelled Edit Order',
          phone: '0812345678',
          address: 'E2E test address',
          deliveryDate: new Date().toISOString().slice(0, 10),
          items: [],
          status: 'pending',
        }],
      },
    })
    await page.goto('/')
    await login(page, 'admin')
    await page.evaluate(() => window.switchView('admin'))
    await page.evaluate(() => window.openEditOrderModal('E2E-CANCEL-EDIT'))

    const quantity = page.locator('#gen-addon-boxes-grid input[data-role="qty"]').first()
    await quantity.fill('75')
    await page.locator('#btn-close-order-modal-x').click()
    await page.evaluate(() => window.switchView('pos_intake'))

    await expect(page.locator('#view-pos_intake')).toBeVisible()
    await expect(quantity).toHaveValue('0')
    await expect(page.locator('#order-modal-live-summary')).toContainText('ยังไม่ได้ระบุจำนวนสินค้า')
    await expect(page.locator('#order-modal-inline-error')).toBeHidden()
  })

  test('closes customer search results on outside click and still allows selecting a customer', async ({ page }) => {
    await mockBackend(page, {
      customerState: {
        customers: [{
          id: 'E2E-CUSTOMER',
          category: 'general',
          name: 'E2E Dropdown Customer',
          phone: '081-234-5678',
          address: 'E2E test address',
          ordersCount: 0,
          totalBoxes: 0,
        }],
      },
    })
    await page.goto('/')
    await login(page, 'admin')
    await page.evaluate(() => window.openAddOrderModal('general'))

    const searchInput = page.locator('#gen-customer-search-input')
    const results = page.locator('#gen-customer-search-results')
    await searchInput.fill('Dropdown')
    await expect(results).toBeVisible()

    await page.locator('#gen-customer-name').click()
    await expect(results).toBeHidden()

    await searchInput.fill('Dropdown')
    await expect(results).toBeVisible()
    await results.getByText('E2E Dropdown Customer', { exact: true }).click()
    await expect(results).toBeHidden()
    await expect(searchInput).toHaveValue('E2E Dropdown Customer (081-234-5678)')
  })

  test('saves a normal order with the exact selected quantity to the mocked API', async ({ page }) => {
    const { savedSnapshots } = await mockBackend(page)
    await page.goto('/')
    await login(page, 'admin')
    await page.evaluate(() => window.openAddOrderModal('general'))

    const orderModal = page.locator('#modal-add-order')
    await orderModal.locator('#gen-customer-name').fill('E2E QA Order')
    await orderModal.locator('#gen-customer-phone').fill('0812345678')
    await orderModal.locator('#gen-addr-detail').fill('QA E2E - DO NOT SHIP')
    const quantity = orderModal.locator('#gen-addon-boxes-grid input[data-role="qty"]').first()
    await quantity.fill('1')
    await expect(quantity).toHaveValue('1')

    await orderModal.locator('#btn-submit-order-modal').click()
    const reviewModal = page.locator('#modal-universal-summary-review')
    await expect(reviewModal).toBeVisible()
    await expect(reviewModal).toContainText('E2E QA Order')
    await reviewModal.locator('#btn-summary-review-confirm').click()

    await expect.poll(
      () => savedSnapshots.some((snapshot) =>
        snapshot.orders?.some((order) => order.customerName === 'E2E QA Order')),
      { timeout: 5_000 },
    ).toBe(true)
    const savedOrder = savedSnapshots
      .flatMap((snapshot) => snapshot.orders || [])
      .find((order) => order.customerName === 'E2E QA Order')
    expect(savedOrder.items).toHaveLength(1)
    expect(savedOrder.items[0].qty).toBe(1)
    expect(savedOrder.status).toBe('pending')
  })

  test('saves account password changes through the backend without local password storage', async ({ page }) => {
    const { savedSnapshots, updatedUsers } = await mockBackend(page)
    await page.goto('/')
    await page.evaluate(() => window.fillRoleCredentials('admin'))
    await expect(page.locator('#login-password')).toHaveValue('')
    await login(page, 'admin')
    await page.evaluate(() => window.switchView('settings'))

    await expect(page.locator('#setting-admin-pass')).toHaveValue('')
    await expect(page.locator('#setting-order-pass')).toHaveValue('')
    await expect(page.locator('#setting-staff-pass')).toHaveValue('')
    await page.locator('#setting-brand-name').fill('E2E Orange Farm')
    await page.locator('#setting-staff-pass').fill('new-staff-password')
    await page.locator('button[onclick="saveSecuritySettings()"]').click()

    const confirmModal = page.locator('#modal-universal-summary-review')
    await expect(confirmModal).toBeVisible()
    await confirmModal.locator('#btn-summary-review-confirm').click()
    await expect.poll(() => updatedUsers.length).toBe(1)
    await expect.poll(
      () => savedSnapshots.some((snapshot) =>
        snapshot.systemSettings?.brandName === 'E2E Orange Farm'),
    ).toBe(true)

    expect(updatedUsers).toEqual([{
      id: 'USR-staff',
      body: { password: 'new-staff-password' },
    }])
    await expect(page.locator('#setting-staff-pass')).toHaveValue('')
    expect(await page.evaluate(() =>
      localStorage.getItem('PIYAPORN_USERS_DB_V18_RECV'))).toBeNull()
    expect(JSON.stringify(savedSnapshots)).not.toContain('new-staff-password')
  })

  test('requires a fresh login after changing the active admin password', async ({ page }) => {
    const { updatedUsers } = await mockBackend(page)
    await page.goto('/')
    await login(page, 'admin')
    await page.evaluate(() => window.switchView('settings'))
    await page.locator('#setting-admin-pass').fill('new-admin-password')
    await page.locator('button[onclick="saveSecuritySettings()"]').click()

    const confirmModal = page.locator('#modal-universal-summary-review')
    await expect(confirmModal).toBeVisible()
    await confirmModal.locator('#btn-summary-review-confirm').click()
    await expect(page.locator('#login-overlay')).toBeVisible()
    expect(updatedUsers).toEqual([{
      id: 'USR-admin',
      body: { password: 'new-admin-password' },
    }])
  })

  test('keeps login usable when the session check times out', async ({ page }) => {
    test.setTimeout(30_000)
    await mockBackend(page, { delaySession: true })
    await page.goto('/')
    await page.waitForFunction(() => window.__appInitDone === true, null, { timeout: 16_000 })

    await expect(page.locator('#login-overlay')).toBeVisible()
    await expect(page.locator('#toast-message')).toContainText('เชื่อมต่อ Backend ไม่สำเร็จ')

    await login(page, 'admin')
    await expect(page.locator('#view-tv')).toBeVisible()
  })

  test('rejects invalid credentials and supports logout', async ({ page }) => {
    await mockBackend(page)
    await page.goto('/')
    await page.waitForFunction(() => window.__appInitDone === true)

    await page.locator('#login-username').fill('admin')
    await page.locator('#login-password').fill('wrong-password')
    await page.locator('#login-form button[type="submit"]').click()
    await expect(page.locator('#login-error-msg')).toBeVisible()
    await expect(page.locator('#login-overlay')).toBeVisible()

    await login(page, 'admin')
    await logout(page)
  })

  test('Admin can open all 19 application views', async ({ page }) => {
    await mockBackend(page)
    await page.goto('/')
    await login(page, 'admin')

    const viewsByGroup = {
      monitor: ['tv', 'packing'],
      orders: ['pos_intake', 'admin', 'preorder', 'transfer', 'claims', 'archive'],
      warehouse: ['stock', 'receiving', 'outbound', 'audit'],
      products: ['catalog', 'products', 'pricing'],
      finance: ['apar', 'sales'],
      system: ['customers', 'settings'],
    }

    for (const [group, views] of Object.entries(viewsByGroup)) {
      await page.locator(`#nav-group-${group}`).click()
      for (const view of views) {
        const tab = page.locator(`#btn-tab-${view}`)
        await expect(tab).toBeVisible()
        await tab.click()
        await expect(page.locator(`#view-${view}`)).toBeVisible()
      }
    }

    expect(Object.values(viewsByGroup).flat()).toHaveLength(19)
  })

  test('Order taker is restricted to the POS-only view', async ({ page }) => {
    await mockBackend(page)
    await page.goto('/')
    await login(page, 'order_taker')
    await expect(page.locator('#view-pos_intake')).toBeVisible()
    await expect(page.locator('#current-user-name')).toHaveText('Order Taker Display')
    await expect(page.locator('#current-user-role')).toHaveText('role: order_taker')

    await expect(page.locator('#nav-group-products')).toBeHidden()
    await expect(page.locator('#nav-group-finance')).toBeHidden()
    await expect(page.locator('#nav-group-system')).toBeHidden()
    await expect(page.locator('#nav-group-monitor')).toBeHidden()
    await expect(page.locator('#btn-tab-settings')).toBeHidden()
    await page.evaluate(() => window.switchView('settings'))
    await expect(page.locator('#view-pos_intake')).toBeVisible()
    await expect(page.locator('#view-settings')).toBeHidden()
    await logout(page)
  })

  test('Staff can access order intake, daily orders, archive, and stock only', async ({ page }) => {
    await mockBackend(page)
    await page.goto('/')
    await login(page, 'staff')
    await expect(page.locator('#view-stock')).toBeVisible()
    await expect(page.locator('#btn-tab-stock')).toBeVisible()

    await expect(page.locator('#nav-group-monitor')).toBeHidden()
    await expect(page.locator('#nav-group-orders')).toBeVisible()
    await expect(page.locator('#nav-group-warehouse')).toBeVisible()
    await expect(page.locator('#nav-group-products')).toBeHidden()
    await expect(page.locator('#nav-group-finance')).toBeHidden()
    await expect(page.locator('#nav-group-system')).toBeHidden()
    await expect(page.locator('#btn-tab-tv')).toBeHidden()
    await expect(page.locator('#btn-tab-packing')).toBeHidden()
    await expect(page.locator('#btn-tab-transfer')).toBeHidden()
    await expect(page.locator('#btn-tab-claims')).toBeHidden()
    await expect(page.locator('#btn-tab-preorder')).toBeHidden()
    await expect(page.locator('#btn-tab-receiving')).toBeHidden()
    await expect(page.locator('#btn-tab-outbound')).toBeHidden()
    await expect(page.locator('#btn-tab-audit')).toBeHidden()

    await page.locator('#nav-group-orders').click()
    await expect(page.locator('#btn-tab-pos_intake')).toBeVisible()
    await expect(page.locator('#btn-tab-admin')).toBeVisible()
    await expect(page.locator('#btn-tab-archive')).toBeVisible()
    await page.locator('#btn-tab-pos_intake').click()
    await expect(page.locator('#view-pos_intake')).toBeVisible()
    await page.locator('#btn-tab-admin').click()
    await expect(page.locator('#view-admin')).toBeVisible()
    await page.locator('#btn-tab-archive').click()
    await expect(page.locator('#view-archive')).toBeVisible()

    await page.evaluate(() => window.switchView('claims'))
    await expect(page.locator('#view-archive')).toBeVisible()
    await expect(page.locator('#view-claims')).toBeHidden()
    await page.locator('#nav-group-warehouse').click()
    await expect(page.locator('#view-stock')).toBeVisible()

    await page.setViewportSize({ width: 390, height: 844 })
    await expect(page.locator('#mob-nav-group-warehouse')).toBeVisible()
    await expect(page.locator('#mob-nav-group-orders')).toBeVisible()
    await expect(page.locator('#mob-nav-group-monitor')).toBeHidden()
    await page.locator('#mob-nav-group-orders').click()
    await page.locator('#btn-tab-pos_intake').click()
    await expect(page.locator('#view-pos_intake')).toBeVisible()
    await page.evaluate(() => window.switchView('receiving'))
    await expect(page.locator('#view-pos_intake')).toBeVisible()
    await expect(page.locator('#view-receiving')).toBeHidden()
    await page.evaluate(() => window.switchView('customers'))
    await expect(page.locator('#view-pos_intake')).toBeVisible()
    await expect(page.locator('#view-customers')).toBeHidden()
    await logout(page)
  })
})
