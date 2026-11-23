export const defaultSalesChannels = [
  'The Mall',
  'TikTok',
  'ราดหน้า',
  'ขายส่ง (กก.)',
  'ทั่วไป (กล่อง)',
]

function createPrices(values) {
  return Object.fromEntries(
    defaultSalesChannels.map((channel) => [channel, values[channel]]),
  )
}

export const defaultProducts = [
  {
    id: 'grade-3',
    name: 'ส้มสายน้ำผึ้ง เบอร์ 3',
    variety: 'สายน้ำผึ้ง',
    format: 'weight',
    grade: '3',
    unit: 'กก.',
    kgPerUnit: 1,
    prices: createPrices({
      'The Mall': 62,
      TikTok: 65,
      ราดหน้า: 48,
      'ขายส่ง (กก.)': 42,
      'ทั่วไป (กล่อง)': 58,
    }),
  },
  {
    id: 'grade-4',
    name: 'ส้มสายน้ำผึ้ง เบอร์ 4',
    variety: 'สายน้ำผึ้ง',
    format: 'weight',
    grade: '4',
    unit: 'กก.',
    kgPerUnit: 1,
    prices: createPrices({
      'The Mall': 58,
      TikTok: 62,
      ราดหน้า: 43,
      'ขายส่ง (กก.)': 38,
      'ทั่วไป (กล่อง)': 53,
    }),
  },
  {
    id: 'grade-5',
    name: 'ส้มสายน้ำผึ้ง เบอร์ 5',
    variety: 'สายน้ำผึ้ง',
    format: 'weight',
    grade: '5',
    unit: 'กก.',
    kgPerUnit: 1,
    prices: createPrices({
      'The Mall': 52,
      TikTok: 57,
      ราดหน้า: 38,
      'ขายส่ง (กก.)': 32,
      'ทั่วไป (กล่อง)': 48,
    }),
  },
  {
    id: 'grade-6',
    name: 'ส้มสายน้ำผึ้ง เบอร์ 6',
    variety: 'สายน้ำผึ้ง',
    format: 'weight',
    grade: '6',
    unit: 'กก.',
    kgPerUnit: 1,
    prices: createPrices({
      'The Mall': 43,
      TikTok: 48,
      ราดหน้า: 31,
      'ขายส่ง (กก.)': 25,
      'ทั่วไป (กล่อง)': 40,
    }),
  },
  {
    id: 'box-3kg',
    name: 'กล่อง TikTok ส้มสายน้ำผึ้ง 3 กก.',
    variety: 'สายน้ำผึ้ง',
    format: 'tiktok-box',
    grade: '4',
    unit: 'กล่อง',
    kgPerUnit: 3,
    boxStockKey: 'กล่อง TikTok 3 กก.',
    prices: createPrices({
      'The Mall': 245,
      TikTok: 215,
      ราดหน้า: 190,
      'ขายส่ง (กก.)': 170,
      'ทั่วไป (กล่อง)': 225,
    }),
  },
  {
    id: 'box-5kg',
    name: 'กล่องหูหิ้วทอง ส้มสายน้ำผึ้ง 5 กก.',
    variety: 'สายน้ำผึ้ง',
    format: 'tiktok-box',
    grade: '4',
    unit: 'กล่อง',
    kgPerUnit: 5,
    boxStockKey: 'กล่องหูหิ้วทอง 5 กก.',
    prices: createPrices({
      'The Mall': 380,
      TikTok: 350,
      ราดหน้า: 310,
      'ขายส่ง (กก.)': 280,
      'ทั่วไป (กล่อง)': 360,
    }),
  },
  {
    id: 'box-10kg',
    name: 'กล่องลูกฟูก 10 กก. คละเบอร์',
    variety: 'สายน้ำผึ้ง',
    format: 'mixed-box',
    gradeAllocations: { '3': 0.25, '4': 0.25, '5': 0.25, '6': 0.25 },
    unit: 'กล่อง',
    kgPerUnit: 10,
    boxStockKey: 'กล่องลูกฟูก 10 กก.',
    prices: createPrices({
      'The Mall': 690,
      TikTok: 640,
      ราดหน้า: 580,
      'ขายส่ง (กก.)': 520,
      'ทั่วไป (กล่อง)': 660,
    }),
  },
  {
    id: 'gift-set-24',
    name: 'กิ๊ฟเซ็ต 24 ลูกเบอร์ 5',
    variety: 'สายน้ำผึ้ง',
    format: 'counted-box',
    grade: '5',
    unit: 'กล่อง',
    kgPerUnit: 6,
    boxStockKey: 'กิ๊ฟเซ็ต 24 ลูกเบอร์ 5',
    prices: createPrices({
      'The Mall': 1290,
      TikTok: 1190,
      ราดหน้า: 1150,
      'ขายส่ง (กก.)': 1050,
      'ทั่วไป (กล่อง)': 1250,
    }),
  },
]

export const defaultMasterData = {
  orangeGrades: ['3', '4', '5', '6', 'juicing'],
  boxTypes: [
    'กล่อง TikTok 3 กก.',
    'กล่องหูหิ้วทอง 5 กก.',
    'กล่องลูกฟูก 10 กก.',
    'กล่องคละเบอร์',
    'กิ๊ฟเซ็ต 24 ลูกเบอร์ 5',
  ],
  basketTypes: ['ตะกร้าหูเหล็กสวน', 'ตะกร้าพลาสติกส้ม'],
  branches: [
    'โรงคัดบรรจุฝาง',
    'ตลาดไท',
    'ตลาดสี่มุมเมือง',
    'The Mall Siam Paragon',
    'ร้านราดหน้าป้าภา สาขา 1',
    'ร้านราดหน้าป้าภา สาขา 2',
    'ร้านราดหน้าป้าภา สาขา 3',
  ],
  boxCosts: {
    'กล่อง TikTok 3 กก.': 9.5,
    'กล่องหูหิ้วทอง 5 กก.': 15,
    'กล่องลูกฟูก 10 กก.': 22,
    'กล่องคละเบอร์': 18,
    'กิ๊ฟเซ็ต 24 ลูกเบอร์ 5': 35,
  },
  syncUrl: '',
}

export const defaultStockLots = [
  {
    id: 'LOT-20261120-01',
    source: 'สวนเราเอง',
    sourceName: 'แปลง A สวนส้มฝาง อ.ฝาง จ.เชียงใหม่',
    receivedAt: '2026-11-20',
    expiresAt: '2026-11-30',
    receivedKg: 1500,
    remainingKg: 1330,
    receivedKgByGrade: { '3': 300, '4': 420, '5': 480, '6': 200, juicing: 100 },
    remainingKgByGrade: { '3': 280, '4': 390, '5': 400, '6': 170, juicing: 90 },
    costPerKg: 28.5,
    basketCount: 0,
  },
  {
    id: 'LOT-20261122-01',
    source: 'แผงนอก',
    sourceName: 'แผงเฮียชัย ตลาดมโนราห์',
    receivedAt: '2026-11-22',
    expiresAt: '2026-12-02',
    receivedKg: 800,
    remainingKg: 720,
    receivedKgByGrade: { '3': 100, '4': 180, '5': 240, '6': 180, juicing: 100 },
    remainingKgByGrade: { '3': 90, '4': 170, '5': 220, '6': 150, juicing: 90 },
    costByGrade: { '3': 34, '4': 32, '5': 29, '6': 25, juicing: 18 },
    basketCount: 0,
  },
]

export const defaultOrangeKgStock = defaultStockLots.reduce((stock, lot) => {
  for (const [grade, quantity] of Object.entries(lot.remainingKgByGrade)) {
    stock[grade] = Number(stock[grade] || 0) + quantity
  }
  return stock
}, {})

export const defaultBoxStock = {
  'กล่อง TikTok 3 กก.': 240,
  'กล่องหูหิ้วทอง 5 กก.': 180,
  'กล่องลูกฟูก 10 กก.': 85,
  'กล่องคละเบอร์': 48,
  'กิ๊ฟเซ็ต 24 ลูกเบอร์ 5': 36,
}

export const defaultBaskets = [
  {
    id: 'BASKET-001',
    customerId: 'CUS-001',
    customer: 'เฮียตี๋ ค้าส่งผลไม้',
    quantityOutstanding: 12,
    lastMovement: '2026-11-22',
  },
  {
    id: 'BASKET-002',
    customerId: 'CUS-002',
    customer: 'เจ๊หงส์ ส้มสด',
    quantityOutstanding: 8,
    lastMovement: '2026-11-21',
  },
  {
    id: 'BASKET-003',
    customerId: 'CUS-004',
    customer: 'ร้านราดหน้าป้าภา สาขา 1',
    quantityOutstanding: 4,
    lastMovement: '2026-11-20',
  },
  {
    id: 'BASKET-004',
    customerId: 'ORCHARD-TRUCK',
    customer: 'รถสวน',
    quantityOutstanding: 18,
    lastMovement: '2026-11-22',
  },
]

export const defaultCustomers = [
  {
    id: 'CUS-001',
    name: 'เฮียตี๋ ค้าส่งผลไม้',
    phone: '080-000-1001',
    address: 'ตลาดไท อ.คลองหลวง จ.ปทุมธานี',
    outstandingBaskets: 12,
    lifetimeOrders: 126,
    lifetimeSales: 682400,
    priceHistory: [
      { date: '2026-11-18', channel: 'ขายส่ง (กก.)', product: 'ส้มสายน้ำผึ้ง เบอร์ 5', unitPrice: 32, lotId: 'LOT-20261120-01' },
      { date: '2026-11-22', channel: 'ขายส่ง (กก.)', product: 'ส้มสายน้ำผึ้ง เบอร์ 5', unitPrice: 32, lotId: 'LOT-20261122-01' },
    ],
  },
  {
    id: 'CUS-002',
    name: 'เจ๊หงส์ ส้มสด',
    phone: '080-000-1002',
    address: 'ตลาดสี่มุมเมือง อ.ลำลูกกา จ.ปทุมธานี',
    outstandingBaskets: 8,
    lifetimeOrders: 92,
    lifetimeSales: 438250,
    priceHistory: [
      { date: '2026-11-21', channel: 'ขายส่ง (กก.)', product: 'ส้มสายน้ำผึ้ง เบอร์ 4', unitPrice: 38, lotId: 'LOT-20261120-01' },
    ],
  },
  {
    id: 'CUS-003',
    name: 'Gourmet Market - The Mall Siam Paragon',
    phone: '080-000-1003',
    address: '991 ศูนย์การค้าสยามพารากอน เขตปทุมวัน กรุงเทพฯ',
    outstandingBaskets: 0,
    lifetimeOrders: 48,
    lifetimeSales: 512800,
    priceHistory: [
      { date: '2026-11-18', channel: 'The Mall', product: 'กิ๊ฟเซ็ต 24 ลูกเบอร์ 5', unitPrice: 1290, lotId: 'LOT-20261120-01' },
    ],
  },
  {
    id: 'CUS-004',
    name: 'ร้านราดหน้าป้าภา สาขา 1',
    phone: '080-000-1004',
    address: 'ต.เวียง อ.ฝาง จ.เชียงใหม่',
    outstandingBaskets: 4,
    lifetimeOrders: 64,
    lifetimeSales: 186400,
    priceHistory: [],
  },
  {
    id: 'CUS-005',
    name: 'ร้านราดหน้าป้าภา สาขา 2',
    phone: '080-000-1005',
    address: 'ต.แม่ข่า อ.ฝาง จ.เชียงใหม่',
    outstandingBaskets: 0,
    lifetimeOrders: 37,
    lifetimeSales: 108750,
    priceHistory: [],
  },
  {
    id: 'CUS-006',
    name: 'ร้านราดหน้าป้าภา สาขา 3',
    phone: '080-000-1006',
    address: 'ต.สันทราย อ.ฝาง จ.เชียงใหม่',
    outstandingBaskets: 0,
    lifetimeOrders: 29,
    lifetimeSales: 82400,
    priceHistory: [],
  },
  {
    id: 'CUS-007',
    name: 'คุณน้ำฝน (TikTok Shop)',
    phone: '080-000-1007',
    address: 'อ.เมือง จ.นนทบุรี',
    outstandingBaskets: 0,
    lifetimeOrders: 58,
    lifetimeSales: 246900,
    priceHistory: [
      { date: '2026-11-22', channel: 'TikTok', product: 'กล่อง TikTok ส้มสายน้ำผึ้ง 3 กก.', unitPrice: 215, lotId: 'LOT-20261122-01' },
    ],
  },
]

export const defaultPayables = [
  {
    id: 'AP-20261122-01',
    type: 'ผลส้ม',
    supplier: 'แผงเฮียชัย ตลาดมโนราห์',
    description: 'รับส้มล็อต LOT-20261122-01 · 800 กก.',
    amount: 22420,
    date: '2026-11-22',
    dueDate: '2026-11-29',
    paid: false,
  },
]
