import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { getTodayDateKey } from '../../context/orangeFarmState.js'
import { useOrangeFarm } from '../../context/useOrangeFarm.js'
import { adminAndStaffRoles, requireRole } from '../../navigation/rolePermissions.js'
import './orders.css'

function TransferView({ role }) {
  const { orders, setOrders, transfers, addTransfer, addOrder } = useOrangeFarm()
  const [searchParams] = useSearchParams()
  const [sourceId, setSourceId] = useState(() => searchParams.get('source') || '')
  const [destinationType, setDestinationType] = useState('order')
  const [destinationId, setDestinationId] = useState('')
  const [quantity, setQuantity] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const sourceOrders = orders.filter(
    (order) =>
      order.status === 'sent' &&
      ['ขายส่ง (กก.)', 'ราดหน้า'].includes(order.channel) &&
      Number(order.orangeKg || 0) +
        Number(order.transferredInKg || 0) -
        Number(order.transferredOutKg || 0) > 0,
  )
  const destinationOrders = orders.filter(
    (order) =>
      order.id !== sourceId &&
      (order.status === 'packing' || order.status === 'ready'),
  )
  const sourceOrder = sourceOrders.find((order) => order.id === sourceId)
  const availableKg = sourceOrder
    ? Math.max(
        0,
        Number(sourceOrder.orangeKg || 0) +
          Number(sourceOrder.transferredInKg || 0) -
          Number(sourceOrder.transferredOutKg || 0),
      )
    : 0

  function submitTransfer(event) {
    event.preventDefault()
    setError('')
    setSuccess('')
    if (!requireRole(role, adminAndStaffRoles, setError)) {
      return
    }
    const kg = Number(quantity)
    if (!sourceOrder) {
      setError('กรุณาเลือกบิลต้นทาง')
      return
    }
    if (!Number.isFinite(kg) || kg <= 0 || kg > availableKg) {
      setError(`กรุณาระบุน้ำหนักตั้งแต่ 0.1 ถึง ${availableKg} กก.`)
      return
    }
    if (destinationType === 'order' && !destinationOrders.some((order) => order.id === destinationId)) {
      setError('กรุณาเลือกบิลปลายทาง')
      return
    }
    if (destinationType === 'order' && destinationId === sourceId) {
      setError('บิลต้นทางและปลายทางต้องไม่ซ้ำกัน')
      return
    }

    const destinationOrder = destinationOrders.find((order) => order.id === destinationId)
    const transferId = `TR-${String(transfers.length + 1).padStart(3, '0')}`
    let branchOrderId = null
    if (destinationType === 'branch') {
      const date = getTodayDateKey()
      branchOrderId = `ORD-${date.replace(/-/g, '')}-${transferId}`
      addOrder({
        id: branchOrderId,
        customerId: 'BRANCH-RADNA',
        customer: 'สาขาร้านราดหน้า',
        channel: 'ราดหน้า',
        items: [{
          id: transferId,
          name: `ส้มรับโอนจาก ${sourceOrder.id}`,
          quantity: kg,
          unit: 'กก.',
          unitPrice: 0,
          kgPerUnit: 1,
          grade: 'mixed',
        }],
        boxes: 0,
        orangeKg: kg,
        totalAmount: 0,
        paymentMethod: 'transfer',
        paymentStatus: 'transferred',
        transferOrder: true,
        status: 'packing',
        date,
      })
    }

    const transfer = {
      id: transferId,
      sourceOrderId: sourceOrder.id,
      sourceCustomer: sourceOrder.customer,
      destinationType,
      destinationOrderId: destinationOrder?.id || branchOrderId,
      destination: destinationOrder?.customer || 'สาขาร้านราดหน้า',
      orangeKg: kg,
      date: getTodayDateKey(),
    }
    setOrders((currentOrders) =>
      currentOrders.map((order) =>
        order.id === sourceOrder.id
          ? { ...order, transferredOutKg: Number(order.transferredOutKg || 0) + kg }
          : order.id === destinationOrder?.id
            ? { ...order, transferredInKg: Number(order.transferredInKg || 0) + kg }
            : order,
      ),
    )
    addTransfer(transfer)
    setQuantity('')
    setSuccess(`บันทึกการโยกส้ม ${kg} กก. แล้ว`)
  }

  return (
    <div className="orders-page">
      <div className="orders-page-heading">
        <div>
          <p className="eyebrow">ออเดอร์และเคลม</p>
          <h2>โยกส้มระหว่างบิล</h2>
        </div>
        <span className="count-badge">{transfers.length} รายการ</span>
      </div>
      <form className="form-card orders-form" onSubmit={submitTransfer}>
        <div className="section-heading">
          <div>
            <h2>บันทึกการโยกส้ม</h2>
            <p>ระบุส้มเหลือจากบิลที่จัดเสร็จหรือส่งแล้ว และเลือกปลายทาง</p>
          </div>
        </div>
        <div className="orders-form-grid">
          <div className="orders-field">
            <label htmlFor="transfer-source">บิลต้นทาง</label>
            <select
              id="transfer-source"
              className="orders-input"
              value={sourceId}
              onChange={(event) => setSourceId(event.target.value)}
              required
            >
              <option value="">เลือกบิลต้นทาง</option>
              {sourceOrders.map((order) => (
                <option key={order.id} value={order.id}>
                  {order.id} · {order.customer} · เหลือสูงสุด {Math.max(0, order.orangeKg + (order.transferredInKg || 0) - (order.transferredOutKg || 0))} กก.
                </option>
              ))}
            </select>
          </div>
          <div className="orders-field">
            <label htmlFor="transfer-quantity">น้ำหนักส้มที่โยก (กก.)</label>
            <input
              id="transfer-quantity"
              className="orders-input"
              type="number"
              min="0.1"
              max={sourceOrder ? availableKg : undefined}
              step="0.1"
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              required
            />
          </div>
        </div>
        <fieldset className="orders-fieldset">
          <legend>ปลายทาง</legend>
          <label className="orders-choice">
            <input
              type="radio"
              name="transfer-destination"
              checked={destinationType === 'order'}
              onChange={() => setDestinationType('order')}
            />
            ออเดอร์อื่น
          </label>
          <label className="orders-choice">
            <input
              type="radio"
              name="transfer-destination"
              checked={destinationType === 'branch'}
              onChange={() => setDestinationType('branch')}
            />
            สาขาร้านราดหน้า
          </label>
        </fieldset>
        {destinationType === 'order' && (
          <div className="orders-field">
            <label htmlFor="transfer-target">เลือกบิลปลายทาง</label>
            <select
              id="transfer-target"
              className="orders-input"
              value={destinationId}
              onChange={(event) => setDestinationId(event.target.value)}
              required
            >
              <option value="">เลือกบิลปลายทาง</option>
              {destinationOrders.map((order) => (
                <option key={order.id} value={order.id}>
                  {order.id} · {order.customer}
                </option>
              ))}
            </select>
          </div>
        )}
        {error && <p className="form-error" role="alert">{error}</p>}
        {success && <p className="orders-success" role="status">{success}</p>}
        <button className="primary-button" type="submit">บันทึกการโยกส้ม</button>
      </form>
      <section className="records-section">
        <div className="section-heading">
          <div><h2>ประวัติการโยก</h2></div>
        </div>
        {transfers.length === 0 ? (
          <p className="empty-state">ยังไม่มีรายการโยกส้ม</p>
        ) : (
          <div className="orders-table-wrap">
            <table className="orders-table">
              <thead><tr><th>วันที่</th><th>จากบิล</th><th>ปลายทาง</th><th>จำนวน</th></tr></thead>
              <tbody>
                {transfers.map((transfer) => (
                  <tr key={transfer.id}>
                    <td>{transfer.date}</td>
                    <td>{transfer.sourceOrderId} · {transfer.sourceCustomer}</td>
                    <td>{transfer.destinationOrderId || transfer.destination}</td>
                    <td>{transfer.orangeKg} กก.</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

export default TransferView
