import { useState } from 'react'
import { addDaysToDateKey, getTodayDateKey } from '../../context/orangeFarmState.js'
import { useOrangeFarm } from '../../context/useOrangeFarm.js'
import { adminRoles, requireRole } from '../../navigation/rolePermissions.js'
import { formatCurrency } from '../orders/orderUtils.js'
import '../erp.css'

function ApArView({ role }) {
  const {
    orders,
    setOrders,
    payables,
    setPayables,
    refundHistory,
    addRefundRecord,
  } = useOrangeFarm()
  const [activeTab, setActiveTab] = useState('ar')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const receivables = orders.filter(
    (order) =>
      (order.paymentStatus === 'credit' || order.paymentStatus === 'deposit') &&
      Number(order.remainingDue || 0) > 0,
  )
  const unpaidPayables = payables.filter((payable) => !payable.paid)
  const pendingRefunds = orders.filter((order) => Number(order.refundDue || 0) > 0)

  function extendDueDate(order, days) {
    setError('')
    if (!requireRole(role, adminRoles, setError)) {
      return
    }
    const dueDate = addDaysToDateKey(order.dueDate || getTodayDateKey(), days)
    setOrders((current) =>
      current.map((item) => item.id === order.id ? { ...item, dueDate } : item),
    )
    setMessage(`เลื่อนนัดชำระบิล ${order.id} เป็น ${dueDate} แล้ว`)
  }

  function receivePayment(order) {
    setError('')
    if (!requireRole(role, adminRoles, setError)) {
      return
    }
    setOrders((current) =>
      current.map((item) =>
        item.id === order.id
          ? {
              ...item,
              paymentStatus: 'paid',
              remainingDue: 0,
              paidAt: getTodayDateKey(),
            }
          : item,
      ),
    )
    setMessage(`รับชำระบิล ${order.id} และปิดยอดแล้ว`)
  }

  function payPayable(payable) {
    setError('')
    if (!requireRole(role, adminRoles, setError)) {
      return
    }
    setPayables((current) =>
      current.map((item) =>
        item.id === payable.id
          ? { ...item, paid: true, paidAt: getTodayDateKey() }
          : item,
      ),
    )
    setMessage(`บันทึกจ่าย ${payable.id} แล้ว`)
  }

  function processRefund(order) {
    setError('')
    if (!requireRole(role, adminRoles, setError)) {
      return
    }
    const amount = Number(order.refundDue)
    if (!Number.isFinite(amount) || amount <= 0) {
      setMessage(`ยอดคืนเงินของบิล ${order.id} ไม่ถูกต้อง`)
      return
    }
    if (!window.confirm(`ยืนยันบันทึกคืนเงิน ${formatCurrency(amount)} บาท ให้ ${order.customer}?`)) {
      return
    }

    const date = getTodayDateKey()
    setOrders((current) =>
      current.map((item) =>
        item.id === order.id
          ? {
              ...item,
              refundDue: 0,
              refundStatus: 'refunded',
              refundedAt: date,
            }
          : item,
      ),
    )
    addRefundRecord({
      id: `REF-${String(refundHistory.length + 1).padStart(3, '0')}`,
      orderId: order.id,
      customerId: order.customerId,
      customer: order.customer,
      amount,
      date,
      method: 'manual',
    })
    setMessage(`บันทึกจ่ายเงินคืนบิล ${order.id} แล้ว`)
  }

  return (
    <div className="erp-page">
      <div className="erp-heading">
        <div><p className="eyebrow">บัญชีและยอดขาย</p><h2>ลูกหนี้และเจ้าหนี้</h2></div>
        <span className="count-badge">AR {receivables.length} · AP {unpaidPayables.length}</span>
      </div>
      <div className="erp-tabs" role="tablist" aria-label="ลูกหนี้และเจ้าหนี้">
        <button type="button" role="tab" aria-selected={activeTab === 'ar'} onClick={() => setActiveTab('ar')}>ลูกหนี้ (AR)</button>
        <button type="button" role="tab" aria-selected={activeTab === 'ap'} onClick={() => setActiveTab('ap')}>เจ้าหนี้ (AP)</button>
        <button type="button" role="tab" aria-selected={activeTab === 'refunds'} onClick={() => setActiveTab('refunds')}>
          คืนเงิน ({pendingRefunds.length})
        </button>
      </div>
      {error && <p className="erp-error" role="alert">{error}</p>}
      {message && <p className="erp-success" role="status">{message}</p>}
      {activeTab === 'ar' ? (
        <section className="erp-card">
          <div className="erp-section-heading"><div><h2>บิลเครดิตค้างชำระ</h2><p>เลื่อนกำหนดชำระหรือรับเงินเพื่อปิดยอด</p></div></div>
          {receivables.length === 0 ? <p className="empty-state">ไม่มีบิลค้างชำระ</p> : (
            <div className="erp-table-wrap">
              <table className="erp-table">
                <thead><tr><th>เลขบิล</th><th>ลูกค้า</th><th>ยอดค้าง</th><th>นัดชำระ</th><th>จัดการ</th></tr></thead>
                <tbody>{receivables.map((order) => (
                  <tr key={order.id}>
                    <th scope="row">{order.id}</th>
                    <td>{order.customer}</td>
                    <td>{formatCurrency(order.remainingDue)} บาท</td>
                    <td>{order.dueDate || order.date}</td>
                    <td>
                      <div className="erp-actions">
                        {[1, 3, 7].map((days) => (
                          <button key={days} className="secondary-button" type="button" onClick={() => extendDueDate(order, days)}>+{days} วัน</button>
                        ))}
                        <button className="primary-button" type="button" onClick={() => receivePayment(order)}>รับเงิน / ปิดบิล</button>
                      </div>
                    </td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </section>
      ) : activeTab === 'ap' ? (
        <section className="erp-card">
          <div className="erp-section-heading"><div><h2>รายการรอจ่าย (AP)</h2><p>เจ้าหนี้จากการรับส้มและซื้อบรรจุภัณฑ์</p></div></div>
          {unpaidPayables.length === 0 ? <p className="empty-state">ไม่มีเจ้าหนี้ค้างจ่าย</p> : (
            <div className="erp-table-wrap">
              <table className="erp-table">
                <thead><tr><th>รายการ</th><th>ผู้ขาย</th><th>วันที่</th><th>กำหนดจ่าย</th><th>ยอด</th><th></th></tr></thead>
                <tbody>{unpaidPayables.map((payable) => (
                  <tr key={payable.id}>
                    <th scope="row">{payable.description}</th><td>{payable.supplier}</td>
                    <td>{payable.date}</td><td>{payable.dueDate}</td>
                    <td>{formatCurrency(payable.amount)} บาท</td>
                    <td><button className="secondary-button" type="button" onClick={() => payPayable(payable)}>บันทึกจ่าย</button></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </section>
      ) : (
        <div className="erp-page">
          <section className="erp-card">
            <div className="erp-section-heading">
              <div><h2>รายการรอคืนเงิน</h2><p>บิลที่ยกเลิกและมียอดคืนให้ลูกค้า</p></div>
            </div>
            {pendingRefunds.length === 0 ? <p className="empty-state">ไม่มีรายการรอคืนเงิน</p> : (
              <div className="erp-table-wrap">
                <table className="erp-table">
                  <thead><tr><th>เลขบิล</th><th>ลูกค้า</th><th>ยอดคืน</th><th>จัดการ</th></tr></thead>
                  <tbody>{pendingRefunds.map((order) => (
                    <tr key={order.id}>
                      <th scope="row">{order.id}</th>
                      <td>{order.customer}</td>
                      <td>{formatCurrency(order.refundDue)} บาท</td>
                      <td>
                        <button className="primary-button" type="button" onClick={() => processRefund(order)}>
                          บันทึกจ่ายเงินคืนลูกค้า
                        </button>
                      </td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </section>
          <section className="erp-card">
            <div className="erp-section-heading"><div><h2>ประวัติการคืนเงิน</h2></div></div>
            {refundHistory.length === 0 ? <p className="empty-state">ยังไม่มีรายการคืนเงิน</p> : (
              <div className="erp-table-wrap">
                <table className="erp-table">
                  <thead><tr><th>วันที่</th><th>เลขบิล</th><th>ลูกค้า</th><th>ยอดคืน</th><th>วิธี</th></tr></thead>
                  <tbody>{refundHistory.map((refund) => (
                    <tr key={refund.id}>
                      <td>{refund.date}</td>
                      <th scope="row">{refund.orderId}</th>
                      <td>{refund.customer}</td>
                      <td>{formatCurrency(refund.amount)} บาท</td>
                      <td>{refund.method === 'manual' ? 'บันทึกด้วยมือ' : refund.method}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  )
}

export default ApArView
