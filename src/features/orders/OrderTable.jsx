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

function OrderTable({ orders, onAdvanceStatus, onCancel, onPrint }) {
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
            {(onAdvanceStatus || onCancel || onPrint) && <th scope="col">จัดการ</th>}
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
                <td>
                  {order.customer}
                  {order.deliveryDate && (
                    <small className="orders-sub-label">นัดส่ง {order.deliveryDate}</small>
                  )}
                </td>
                <td className="orders-items-cell">{getItemsSummary(order)}</td>
                <td>
                  {order.totalAmount == null
                    ? '—'
                    : `${formatCurrency(order.totalAmount)} บาท`}
                  {Number(order.refundDue || 0) > 0 && (
                    <small className="orders-sub-label">
                      รอคืนเงิน {formatCurrency(order.refundDue)} บาท
                    </small>
                  )}
                </td>
                <td>
                  <span className={`orders-status orders-status-${order.status}`}>
                    {orderStatusLabels[order.status] || order.status}
                  </span>
                </td>
                {(onAdvanceStatus || onCancel || onPrint) && (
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
                      {onCancel && order.status !== 'sent' && order.status !== 'cancelled' &&
                        !order.transferOrder && (
                          <button
                            className="text-button delete-button"
                            type="button"
                            onClick={() => onCancel(order)}
                          >
                            ยกเลิกบิล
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
