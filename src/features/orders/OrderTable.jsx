import {
  formatCurrency,
  getNextOrderStatus,
  orderStatusLabels,
} from './orderUtils.js'

function getItemsSummary(order) {
  const items = order.items?.length
    ? order.items
      .map((item) => `${item.name} ${item.quantity} ${item.unit}`)
      .join(', ')
    : `${order.orangeKg || 0} กก. · ${order.boxes || 0} กล่อง`
  const transfers = [
    order.transferredInKg ? `รับโอน ${order.transferredInKg} กก.` : '',
    order.transferredOutKg ? `โอนออก ${order.transferredOutKg} กก.` : '',
  ].filter(Boolean)
  return [items, ...transfers].join(' · ')
}

function OrderTable({ orders, onAdvanceStatus, onPrint }) {
  if (orders.length === 0) {
    return <p className="empty-state">ไม่พบรายการออเดอร์</p>
  }

  return (
    <div className="orders-table-wrap">
      <table className="orders-table">
        <thead>
          <tr>
            <th scope="col">เลขบิล</th>
            <th scope="col">ลูกค้า</th>
            <th scope="col">รายการส้ม</th>
            <th scope="col">ยอดเงิน</th>
            <th scope="col">สถานะ</th>
            {(onAdvanceStatus || onPrint) && <th scope="col">จัดการ</th>}
          </tr>
        </thead>
        <tbody>
          {orders.map((order) => {
            const nextStatus = getNextOrderStatus(order.status)
            return (
              <tr key={order.id}>
                <th scope="row">
                  <span>{order.id}</span>
                  {order.preOrder && <small className="orders-sub-label">พรีออเดอร์</small>}
                </th>
                <td>{order.customer}</td>
                <td className="orders-items-cell">{getItemsSummary(order)}</td>
                <td>
                  {order.totalAmount == null
                    ? '—'
                    : `${formatCurrency(order.totalAmount)} บาท`}
                </td>
                <td>
                  <span className={`orders-status orders-status-${order.status}`}>
                    {orderStatusLabels[order.status] || order.status}
                  </span>
                </td>
                {(onAdvanceStatus || onPrint) && (
                  <td>
                    <div className="orders-row-actions">
                      {onAdvanceStatus && (
                        <button
                          className="secondary-button"
                          type="button"
                          disabled={!nextStatus}
                          onClick={() => onAdvanceStatus(order, nextStatus)}
                        >
                          {nextStatus ? `เปลี่ยนเป็น${orderStatusLabels[nextStatus]}` : 'สิ้นสุดแล้ว'}
                        </button>
                      )}
                      {onPrint && (
                        <>
                          <button
                            className="text-button"
                            type="button"
                            onClick={() => onPrint(order, 'delivery')}
                          >
                            พิมพ์ใบส่งของ
                          </button>
                          <button
                            className="text-button"
                            type="button"
                            onClick={() => onPrint(order, 'qr')}
                          >
                            พิมพ์สลิป QR
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                )}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export default OrderTable
