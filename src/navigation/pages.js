export const roles = ['admin', 'order_taker', 'staff']

export const roleLabels = {
  admin: 'ผู้ดูแลระบบ',
  order_taker: 'พนักงานรับออเดอร์',
  staff: 'พนักงาน',
}

const allRoles = ['admin', 'order_taker', 'staff']
const orderRoles = ['admin', 'order_taker', 'staff']
const systemRoles = ['admin', 'order_taker']
const adminOnly = ['admin']

export const pageGroups = [
  {
    id: 'monitor',
    title: 'มอนิเตอร์โรงแพ็ค',
    pages: [
      {
        path: '/monitor/tv',
        title: 'จอทีวีโรงแพ็ค',
        view: 'TvMonitorView',
        roles: allRoles,
        description: 'ติดตามออเดอร์ที่กำลังจัด จัดเสร็จ และส่งแล้ว',
      },
      {
        path: '/monitor/packing',
        title: 'สรุปยอดแพ็ค',
        view: 'PackingBoardView',
        roles: allRoles,
        description: 'สรุปน้ำหนักส้มและจำนวนกล่องที่ต้องแพ็ค แยกตามช่องทางขาย',
      },
    ],
  },
  {
    id: 'orders',
    title: 'ออเดอร์และเคลม',
    pages: [
      {
        path: '/orders/intake',
        title: 'รับออเดอร์',
        view: 'PosIntakeView',
        roles: orderRoles,
        description: 'รับออเดอร์ ค้นหาลูกค้า เลือกสินค้า และบันทึกการชำระเงิน',
      },
      {
        path: '/orders/daily',
        title: 'ออเดอร์รายวัน',
        view: 'DailyOrdersView',
        roles: orderRoles,
        description: 'จัดการบิลรายวัน เปลี่ยนสถานะ และพิมพ์เอกสารส่งของ',
      },
      {
        path: '/orders/preorder',
        title: 'พรีออเดอร์',
        view: 'PreOrdersView',
        roles: orderRoles,
        description: 'จัดการรายการพรีออเดอร์และบันทึกมัดจำ',
      },
      {
        path: '/orders/transfer',
        title: 'โยกส้มระหว่างบิล',
        view: 'TransferView',
        roles: orderRoles,
        description: 'โยกสินค้าระหว่างบิลหรือส่งเข้าสาขาร้านราดหน้า',
      },
      {
        path: '/orders/claims',
        title: 'เคลมสินค้า',
        view: 'ClaimsView',
        roles: orderRoles,
        description: 'บันทึกการเคลม เปลี่ยนสินค้า คืนเงิน หรือลดหนี้',
      },
      {
        path: '/orders/archive',
        title: 'ประวัติบิล',
        view: 'OrderArchiveView',
        roles: orderRoles,
        description: 'ค้นหาบิลย้อนหลังตามวันที่ เดือน และปี',
      },
    ],
  },
  {
    id: 'warehouse',
    title: 'คลังและล็อตส้ม',
    pages: [
      {
        path: '/warehouse/stock',
        title: 'ภาพรวมสต็อก',
        view: 'StockOverviewView',
        roles: orderRoles,
        description: 'ดูสต็อกส้ม กล่องเปล่า และตะกร้าหมุนเวียนค้าง',
      },
      {
        path: '/warehouse/receiving',
        title: 'รับส้มเข้าคลัง',
        view: 'LotReceivingView',
        roles: orderRoles,
        description: 'บันทึกรับส้มตามล็อต ต้นทุน และอายุตามวันรับเข้า',
      },
      {
        path: '/warehouse/outbound',
        title: 'ส่งออกและคืนตะกร้า',
        view: 'OutboundReturnView',
        roles: orderRoles,
        description: 'บันทึกส่งออกนอกระบบและคืนตะกร้ารถสวน',
      },
      {
        path: '/warehouse/audit',
        title: 'ตรวจนับสต็อก',
        view: 'StockAuditView',
        roles: orderRoles,
        description: 'เทียบยอดนับจริงกับระบบและบันทึกผลต่าง',
      },
    ],
  },
  {
    id: 'products',
    title: 'สินค้าและราคา',
    pages: [
      {
        path: '/products/catalog',
        title: 'แคตตาล็อกสินค้า',
        view: 'ProductCatalogView',
        roles: adminOnly,
        description: 'ดูสินค้า ราคา ช่องทางขาย และสต็อกที่ผูกไว้',
      },
      {
        path: '/products/builder',
        title: 'สร้างสินค้า',
        view: 'ProductBuilderView',
        roles: adminOnly,
        description: 'สร้างสินค้าตามรูปแบบการขายและการบรรจุ',
      },
      {
        path: '/products/pricing',
        title: 'ตั้งราคาขาย',
        view: 'PricingMatrixView',
        roles: adminOnly,
        description: 'กำหนดราคาขายแยกตามช่องทาง',
      },
    ],
  },
  {
    id: 'finance',
    title: 'บัญชีและยอดขาย',
    pages: [
      {
        path: '/finance/apar',
        title: 'ลูกหนี้และเจ้าหนี้',
        view: 'ApArView',
        roles: adminOnly,
        description: 'จัดการบิลเครดิต ลูกหนี้ และเจ้าหนี้',
      },
      {
        path: '/finance/sales',
        title: 'วิเคราะห์ยอดขาย',
        view: 'SalesAnalyticsView',
        roles: adminOnly,
        description: 'ดูยอดขาย ต้นทุน กำไร และสัดส่วนตามช่องทาง',
      },
    ],
  },
  {
    id: 'system',
    title: 'ลูกค้าและตั้งค่าระบบ',
    pages: [
      {
        path: '/system/customers',
        title: 'ทะเบียนลูกค้า',
        view: 'CustomersView',
        roles: systemRoles,
        description: 'ดูข้อมูลลูกค้า ประวัติซื้อ และตะกร้าค้าง',
      },
      {
        path: '/system/settings',
        title: 'ตั้งค่าระบบ',
        view: 'SettingsView',
        roles: systemRoles,
        description: 'จัดการข้อมูลหลักและการตั้งค่าระบบ',
      },
    ],
  },
]

export const appPages = pageGroups.flatMap((group) =>
  group.pages.map((page) => ({ ...page, groupId: group.id, groupTitle: group.title })),
)

export const homePathByRole = {
  admin: '/monitor/tv',
  order_taker: '/orders/intake',
  staff: '/monitor/tv',
}

export function isValidRole(role) {
  return roles.includes(role)
}

// Temporary testing bypass: every authenticated role can open every frontend page.
export function canAccessPage(role) {
  return isValidRole(role)
}
