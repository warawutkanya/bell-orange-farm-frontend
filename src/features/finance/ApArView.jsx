import { useState } from 'react'
import { addDaysToDateKey, getTodayDateKey } from '../../context/orangeFarmState.js'
import { useOrangeFarm } from '../../context/useOrangeFarm.js'
import { formatCurrency } from '../orders/orderUtils.js'
import '../erp.css'

function ApArView() {
  const { orders, setOrders, payables, setPayables } = useOrangeFarm()
  const [activeTab, setActiveTab] = useState('ar')
  const [message, setMessage] = useState('')

  const receivables = orders.filter(
    (order) =>
      (order.paymentStatus === 'credit' || order.paymentStatus === 'deposit') &&
      Number(order.remainingDue || 0) > 0,
  )
  const unpaidPayables = payables.filter((payable) => !payable.paid)

  function extendDueDate(order, days) {
    const dueDate = addDaysToDateKey(order.dueDate || getTodayDateKey(), days)
    setOrders((current) =>
      current.map((item) => item.id === order.id ? { ...item, dueDate } : item),
    )
    setMessage(`เลื่อนนัดชำระบิล ${order.id} เป็น ${dueDate} แล้ว`)
  }

  function receivePayment(order) {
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
    setPayables((current) =>
      current.map((item) =>
        item.id === payable.id
          ? { ...item, paid: true, paidAt: getTodayDateKey() }
          : item,
      ),
    )
    setMessage(`บันทึกจ่าย ${payable.id} แล้ว`)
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
      </div>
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
      ) : (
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
      )}
    </div>
  )
}

export default ApArView
