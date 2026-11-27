import { useState } from 'react'
import { getTodayDateKey } from '../../context/orangeFarmState.js'
import { useOrangeFarm } from '../../context/useOrangeFarm.js'
import { adminRoles, requireRole } from '../../navigation/rolePermissions.js'
import { formatCurrency, reserveOrderStock } from './orderUtils.js'
import './orders.css'

const claimActions = [
  { value: 'replace', label: 'ส่งสินค้าเปลี่ยน' },
  { value: 'refund', label: 'คืนเงิน' },
  { value: 'reduce_ar', label: 'ลดหนี้' },
]

function ClaimsView({ role }) {
  const {
    orders,
    claims,
    addClaim,
    updateClaim,
    removeClaim: removeClaimRecord,
    masterData,
    stockLots,
    orangeKgStock,
    boxStock,
    setStockLots,
    setOrangeKgStock,
    setBoxStock,
    setOrders,
  } = useOrangeFarm()
  const [orderId, setOrderId] = useState('')
  const [issue, setIssue] = useState('ส้มเน่า')
  const [grade, setGrade] = useState('4')
  const [quantity, setQuantity] = useState(1)
  const [action, setAction] = useState('replace')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [resolutionByClaim, setResolutionByClaim] = useState({})
  const [resolutionAmounts, setResolutionAmounts] = useState({})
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
      grade: issue === 'ส้มเน่า' ? grade : null,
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

  function resolveClaim(claim) {
    setError('')
    setSuccess('')
    const resolution =
      resolutionByClaim[claim.id] || (claim.issue === 'ส้มเน่า' ? 'discard' : 'reduce_ar')
    try {
      let writeOffCost = 0
      if (resolution === 'discard') {
        if (claim.issue !== 'ส้มเน่า' || !claim.grade) {
          throw new Error('ตัดสต็อกได้เฉพาะเคลมส้มเน่าที่ระบุเบอร์ส้ม')
        }
        const stock = reserveOrderStock(
          [{ grade: claim.grade, quantity: claim.quantity, kgPerUnit: 1 }],
          stockLots,
          orangeKgStock,
          boxStock,
        )
        writeOffCost = stock.costOfGoods
        setStockLots(stock.stockLots)
        setOrangeKgStock(stock.orangeKgStock)
        setBoxStock(stock.boxStock)
      } else {
        const order = orders.find((item) => item.id === claim.orderId)
        const reduction = Number(resolutionAmounts[claim.id] ?? claim.amount)
        if (!order || !Number.isFinite(reduction) || reduction <= 0) {
          throw new Error('กรุณาระบุยอดลดหนี้ที่ถูกต้อง')
        }
        const currentBalance = Number(order.remainingDue)
        if (
          !['credit', 'deposit'].includes(order.paymentStatus) ||
          !Number.isFinite(currentBalance) ||
          currentBalance < reduction
        ) {
          throw new Error('ยอดลดหนี้ต้องไม่เกินยอด AR ที่ยังค้างชำระ')
        }
        const remainingDue = Math.max(0, Number((currentBalance - reduction).toFixed(2)))
        setOrders((current) =>
          current.map((item) =>
            item.id === order.id
              ? {
                  ...item,
                  remainingDue,
                  paymentStatus: remainingDue === 0 ? 'paid' : item.paymentStatus,
                }
              : item,
          ),
        )
      }

      updateClaim(claim.id, {
        status: 'resolved',
        resolution,
        resolutionAmount:
          resolution === 'reduce_ar'
            ? Number(resolutionAmounts[claim.id] ?? claim.amount)
            : 0,
        writeOffCost,
        resolvedAt: getTodayDateKey(),
      })
      setSuccess(`ดำเนินการปิดเคลม ${claim.id} แล้ว`)
    } catch (resolutionError) {
      setError(
        resolutionError instanceof Error
          ? resolutionError.message
          : 'ดำเนินการปิดเคลมไม่สำเร็จ',
      )
    }
  }

  function withdrawClaim(claim) {
    setError('')
    setSuccess('')
    if (!requireRole(role, adminRoles, setError)) {
      return
    }
    if (claim.status !== 'pending') {
      setError('ถอนเคสได้เฉพาะเคลมที่ยังไม่ดำเนินการ')
      return
    }
    if (!window.confirm(`ยืนยันถอนเคสเคลม ${claim.id} หรือไม่?`)) {
      return
    }
    removeClaimRecord(claim.id)
    setSuccess(`ถอนเคสเคลม ${claim.id} แล้ว`)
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
          {issue === 'ส้มเน่า' && (
            <div className="orders-field">
              <label htmlFor="claim-grade">เบอร์ส้มที่เคลม</label>
              <select
                id="claim-grade"
                className="orders-input"
                value={grade}
                onChange={(event) => setGrade(event.target.value)}
              >
                {masterData.orangeGrades.map((item) => (
                  <option key={item} value={item}>
                    {item === 'juicing' ? 'ส้มคั้น' : `เบอร์ ${item}`}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="orders-field">
            <label htmlFor="claim-quantity">จำนวนสินค้า</label>
            <input
              id="claim-quantity"
              className="orders-input"
              type="number"
              min={issue === 'ส้มเน่า' ? '0.1' : '1'}
              step={issue === 'ส้มเน่า' ? '0.1' : '1'}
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
                {claims.map((claim) => {
                  const resolution =
                    resolutionByClaim[claim.id] ||
                    (claim.issue === 'ส้มเน่า' ? 'discard' : 'reduce_ar')
                  return (
                    <tr key={claim.id}>
                      <td>{claim.date}</td>
                      <td>{claim.orderId} · {claim.customer}</td>
                      <td>{claim.issue} ({claim.quantity}{claim.grade ? ` กก. · เบอร์ ${claim.grade}` : ''})</td>
                      <td>{claimActions.find((item) => item.value === claim.action)?.label}</td>
                      <td>{claim.amount ? `${formatCurrency(claim.amount)} บาท` : '—'}</td>
                      <td>
                        {claim.status === 'pending' ? (
                          <div className="erp-actions">
                            <select
                              className="orders-input"
                              aria-label={`แนวทางปิดเคลม ${claim.id}`}
                              value={resolution}
                              onChange={(event) =>
                                setResolutionByClaim((current) => ({
                                  ...current,
                                  [claim.id]: event.target.value,
                                }))
                              }
                            >
                              {claim.issue === 'ส้มเน่า' && (
                                <option value="discard">ตัดสต็อกส้มเน่าทิ้ง</option>
                              )}
                              <option value="reduce_ar">ปรับลดยอด AR</option>
                            </select>
                            {resolution === 'reduce_ar' && (
                              <input
                                className="orders-input"
                                aria-label={`ยอดลด AR สำหรับเคลม ${claim.id}`}
                                type="number"
                                min="0.01"
                                step="0.01"
                                value={resolutionAmounts[claim.id] ?? (claim.amount || '')}
                                onChange={(event) =>
                                  setResolutionAmounts((current) => ({
                                    ...current,
                                    [claim.id]: event.target.value,
                                  }))
                                }
                              />
                            )}
                            <button
                              className="secondary-button"
                              type="button"
                              onClick={() => resolveClaim(claim)}
                            >
                              ดำเนินการปิดเคลม
                            </button>
                            {role === 'admin' && (
                              <button
                                className="text-button delete-button"
                                type="button"
                                onClick={() => withdrawClaim(claim)}
                              >
                                ถอนเคสเคลม
                              </button>
                            )}
                          </div>
                        ) : (
                          <span>
                            ดำเนินการแล้ว · {claim.resolution === 'discard'
                              ? `ตัดสต็อก (${formatCurrency(claim.writeOffCost)} บาท)`
                              : `ลด AR ${formatCurrency(claim.resolutionAmount)} บาท`}
                          </span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

export default ClaimsView
