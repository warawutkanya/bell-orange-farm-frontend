export const defaultSalesChannels = [
  'The Mall',
  'TikTok',
  'ราดหน้า',
  'ขายส่ง (กก.)',
  'ทั่วไป (กล่อง)',
]

function createPrices(base, adjustments = {}) {
  return Object.fromEntries(
    defaultSalesChannels.map((channel) => [
      channel,
      base + (adjustments[channel] || 0),
    ]),
  )
}

export const defaultProducts = [
  {
    id: 'grade-3',
    name: 'ส้มเบอร์ 3',
    format: 'weight',
    grade: '3',
    unit: 'กก.',
    kgPerUnit: 1,
    prices: createPrices(58, { 'The Mall': 10, TikTok: 14, ราดหน้า: -4, 'ขายส่ง (กก.)': -12 }),
  },
  {
    id: 'grade-4',
    name: 'ส้มเบอร์ 4',
    format: 'weight',
    grade: '4',
    unit: 'กก.',
    kgPerUnit: 1,
    prices: createPrices(48, { 'The Mall': 10, TikTok: 14, ราดหน้า: -4, 'ขายส่ง (กก.)': -10 }),
  },
  {
    id: 'grade-5',
    name: 'ส้มเบอร์ 5',
    format: 'weight',
    grade: '5',
    unit: 'กก.',
    kgPerUnit: 1,
    prices: createPrices(40, { 'The Mall': 8, TikTok: 12, ราดหน้า: -3, 'ขายส่ง (กก.)': -8 }),
  },
  {
    id: 'grade-6',
    name: 'ส้มเบอร์ 6',
    format: 'weight',
    grade: '6',
    unit: 'กก.',
    kgPerUnit: 1,
    prices: createPrices(32, { 'The Mall': 8, TikTok: 12, ราดหน้า: -2, 'ขายส่ง (กก.)': -7 }),
  },
  {
    id: 'box-3kg',
    name: 'กล่องส้ม 3 กก.',
    format: 'tiktok-box',
    grade: '4',
    unit: 'กล่อง',
    kgPerUnit: 3,
    boxStockKey: '3kg',
    prices: createPrices(180, { 'The Mall': 25, TikTok: 15, 'ทั่วไป (กล่อง)': 10 }),
  },
  {
    id: 'box-5kg',
    name: 'กล่องส้ม 5 กก.',
    format: 'tiktok-box',
    grade: '4',
    unit: 'กล่อง',
    kgPerUnit: 5,
    boxStockKey: '5kg',
    prices: createPrices(280, { 'The Mall': 40, TikTok: 25, 'ทั่วไป (กล่อง)': 15 }),
  },
  {
    id: 'box-10kg',
    name: 'กล่องส้ม 10 กก. คละเบอร์',
    format: 'mixed-box',
    gradeAllocations: { '3': 0.25, '4': 0.25, '5': 0.25, '6': 0.25 },
    unit: 'กล่อง',
    kgPerUnit: 10,
    boxStockKey: '10kg',
    prices: createPrices(520, { 'The Mall': 70, TikTok: 50, 'ทั่วไป (กล่อง)': 30 }),
  },
  {
    id: 'gift-set',
    name: 'กิ๊ฟเซ็ตส้ม',
    format: 'counted-box',
    grade: '3',
    unit: 'กล่อง',
    kgPerUnit: 1,
    boxStockKey: 'giftSet',
    prices: createPrices(170, { 'The Mall': 40, TikTok: 50, 'ทั่วไป (กล่อง)': 25 }),
  },
]

export const defaultMasterData = {
  orangeGrades: ['3', '4', '5', '6', 'juicing'],
  boxTypes: ['3kg', '5kg', '10kg', 'mixed', 'giftSet'],
  basketTypes: ['ตะกร้ามาตรฐาน', 'ตะกร้ารถสวน'],
  branches: ['โรงแพ็คหลัก', 'สาขาร้านราดหน้า'],
  boxCosts: { '3kg': 12, '5kg': 16, '10kg': 24, mixed: 18, giftSet: 20 },
  syncUrl: '',
}
