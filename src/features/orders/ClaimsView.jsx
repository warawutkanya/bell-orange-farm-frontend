import { useState } from 'react'
import { getTodayDateKey } from '../../context/orangeFarmState.js'
import { useOrangeFarm } from '../../context/useOrangeFarm.js'
import './orders.css'

const claimActions = [
  { value: 'replace', label: 'ส่งสินค้าเปลี่ยน' },
  { value: 'refund', label: 'คืนเงิน' },
  { value: 'reduce_ar', label: 'ลดหนี้' },
]

function ClaimsView() {
  const { orders, claims, addClaim } = useOrangeFarm()
  const [orderId, setOrderId] = useState('')
  const [issue, setIssue] = useState('ส้มเน่า')
  const [quantity, setQuantity] = useState(1)
  const [action, setAction] = useState('replace')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  function submitClaim(event) {
    event.preventDefault()
    setError('')
    setSuccess('')
    const order = orders.find((item) => item.id === orderId)
    if (!order) {
      setError('กรุณาเลือกบิลที่ต้องการแจ้งเคลม')
      return
    }
    const claimQuantity = Number(quantity)
    if (!Number.isFinite(claimQuantity) || claimQuantity <= 0) {
      setError('จำนวนสินค้าเคลมต้องมากกว่า 0')
      return
    }
    if (action !== 'replace' && (!Number.isFinite(Number(amount)) || Number(amount) <= 0)) {
      setError('กรุณาระบุจำนวนเงินคืนหรือลดหนี้')
      return
    }

    const claimId = `CL-${Date.now()}`
    addClaim({
      id: claimId,
      orderId,
      customer: order.customer,
      issue,
      quantity: claimQuantity,
      action,
      amount: action === 'replace' ? 0 : Number(amount),
      note: note.trim(),
      date: getTodayDateKey(),
      status: 'pending',
    })
    setOrderId('')
    setQuantity(1)
    setAmount('')
    setNote('')
    setSuccess(`บันทึกเคลม ${claimId} แล้ว`)
  }

  return (
    <div className="orders-page">
      <div className="orders-page-heading">
        <div>
          <p className="eyebrow">ออเดอร์และเคลม</p>
          <h2>แจ้งเคลมสินค้า</h2>
        </div>
        <span className="count-badge">{claims.length} รายการ</span>
      </div>
      <form className="form-card orders-form" onSubmit={submitClaim}>
        <div className="section-heading">
          <div>
            <h2>รายละเอียดการเคลม</h2>
            <p>บันทึกปัญหาสินค้าและแนวทางรับผิดชอบ</p>
          </div>
        </div>
        <div className="orders-form-grid">
          <div className="orders-field">
            <label htmlFor="claim-order">เลขบิล / ลูกค้า</label>
            <select
              id="claim-order"
              className="orders-input"
              value={orderId}
              onChange={(event) => setOrderId(event.target.value)}
              required
            >
              <option value="">เลือกบิล</option>
              {orders.map((order) => (
                <option key={order.id} value={order.id}>{order.id} · {order.customer}</option>
              ))}
            </select>
          </div>
          <div className="orders-field">
            <label htmlFor="claim-issue">ประเภทปัญหา</label>
            <select
              id="claim-issue"
              className="orders-input"
              value={issue}
              onChange={(event) => setIssue(event.target.value)}
            >
              <option>ส้มเน่า</option>
              <option>กล่องแตก</option>
              <option>สินค้าไม่ครบ</option>
              <option>อื่น ๆ</option>
            </select>
          </div>
          <div className="orders-field">
            <label htmlFor="claim-quantity">จำนวนสินค้า</label>
            <input
              id="claim-quantity"
              className="orders-input"
              type="number"
              min="1"
              step="1"
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              required
            />
          </div>
          <div className="orders-field">
            <label htmlFor="claim-action">แนวทางแก้ไข</label>
            <select
              id="claim-action"
              className="orders-input"
              value={action}
              onChange={(event) => setAction(event.target.value)}
            >
              {claimActions.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </div>
          {action !== 'replace' && (
            <div className="orders-field">
              <label htmlFor="claim-amount">
                {action === 'refund' ? 'ยอดคืนเงิน (บาท)' : 'ยอดลดหนี้ (บาท)'}
              </label>
              <input
                id="claim-amount"
                className="orders-input"
                type="number"
                min="0.01"
                step="0.01"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                required
              />
            </div>
          )}
          <div className="orders-field orders-field-wide">
            <label htmlFor="claim-note">รายละเอียดเพิ่มเติม</label>
            <textarea
              id="claim-note"
              className="orders-input orders-textarea"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              rows="3"
            />
          </div>
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        {success && <p className="orders-success" role="status">{success}</p>}
        <button className="primary-button" type="submit">บันทึกเคลม</button>
      </form>
      <section className="records-section">
        <div className="section-heading">
          <div><h2>ประวัติเคลม</h2></div>
        </div>
        {claims.length === 0 ? (
          <p className="empty-state">ยังไม่มีรายการเคลม</p>
        ) : (
          <div className="orders-table-wrap">
            <table className="orders-table">
              <thead><tr><th>วันที่</th><th>บิล / ลูกค้า</th><th>ปัญหา</th><th>แนวทาง</th><th>จำนวนเงิน</th><th>สถานะ</th></tr></thead>
              <tbody>
                {claims.map((claim) => (
                  <tr key={claim.id}>
                    <td>{claim.date}</td>
                    <td>{claim.orderId} · {claim.customer}</td>
                    <td>{claim.issue} ({claim.quantity})</td>
                    <td>{claimActions.find((item) => item.value === claim.action)?.label}</td>
                    <td>{claim.amount ? `${claim.amount.toLocaleString('th-TH')} บาท` : '—'}</td>
                    <td>{claim.status === 'pending' ? 'รอดำเนินการ' : 'ดำเนินการแล้ว'}</td>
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

export default ClaimsView
