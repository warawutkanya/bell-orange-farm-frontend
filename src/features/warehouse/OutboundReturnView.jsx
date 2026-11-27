import { useState } from 'react'
import { getTodayDateKey } from '../../context/orangeFarmState.js'
import { useOrangeFarm } from '../../context/useOrangeFarm.js'
import { adminRoles, requireRole } from '../../navigation/rolePermissions.js'
import { formatCurrency, reserveOrderStock } from '../orders/orderUtils.js'
import '../erp.css'

function OutboundReturnView({ role }) {
  const {
    stockLots,
    orangeKgStock,
    boxStock,
    masterData,
    setStockLots,
    setOrangeKgStock,
    setBoxStock,
    outboundRecords,
    addOutboundRecord,
    baskets,
    setBaskets,
    basketMovements,
    addBasketMovement,
  } = useOrangeFarm()
  const [grade, setGrade] = useState('3')
  const [quantity, setQuantity] = useState('')
  const [recipient, setRecipient] = useState('')
  const [reason, setReason] = useState('')
  const [basketQuantity, setBasketQuantity] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const grades = masterData.orangeGrades.map((key) => ({
    key,
    label: key === 'juicing' ? 'ส้มคั้น' : `เบอร์ ${key}`,
  }))
  const truckBaskets = baskets.find((basket) => basket.customerId === 'ORCHARD-TRUCK')

  function submitOutbound(event) {
    event.preventDefault()
    setError('')
    setSuccess('')
    if (!requireRole(role, adminRoles, setError)) {
      return
    }
    const kg = Number(quantity)
    if (!Number.isFinite(kg) || kg <= 0) {
      setError('กรุณาระบุน้ำหนักที่นำออกให้มากกว่า 0')
      return
    }
    try {
      const nextStock = reserveOrderStock(
        [{ grade, quantity: kg, kgPerUnit: 1 }],
        stockLots,
        orangeKgStock,
        boxStock,
      )
      setStockLots(nextStock.stockLots)
      setOrangeKgStock(nextStock.orangeKgStock)
      setBoxStock(nextStock.boxStock)
      addOutboundRecord({
        id: `OB-${String(outboundRecords.length + 1).padStart(3, '0')}`,
        type: 'outside',
        grade,
        quantity: kg,
        recipient: recipient.trim() || 'ไม่ระบุ',
        reason: reason.trim(),
        costOfGoods: nextStock.costOfGoods,
        date: getTodayDateKey(),
      })
      setQuantity('')
      setRecipient('')
      setReason('')
      setSuccess(`บันทึกนำส้มเบอร์ ${grade} ออก ${kg} กก. แล้ว`)
    } catch (stockError) {
      setError(stockError instanceof Error ? stockError.message : 'ตัดสต็อกไม่สำเร็จ')
    }
  }

  function returnGardenBaskets(event) {
    event.preventDefault()
    setError('')
    setSuccess('')
    if (!requireRole(role, adminRoles, setError)) {
      return
    }
    const count = Number(basketQuantity)
    if (!truckBaskets || !Number.isInteger(count) || count <= 0 || count > truckBaskets.quantityOutstanding) {
      setError(`จำนวนตะกร้าที่คืนต้องอยู่ระหว่าง 1 ถึง ${truckBaskets?.quantityOutstanding || 0} ใบ`)
      return
    }
    setBaskets((current) =>
      current.map((basket) =>
        basket.id === truckBaskets.id
          ? {
              ...basket,
              quantityOutstanding: basket.quantityOutstanding - count,
              lastMovement: getTodayDateKey(),
            }
          : basket,
      ),
    )
    addBasketMovement({
      id: `BM-${String(basketMovements.length + 1).padStart(3, '0')}`,
      basketId: truckBaskets.id,
      customer: 'รถสวน',
      type: 'return-to-orchard',
      quantity: count,
      date: getTodayDateKey(),
    })
    setBasketQuantity('')
    setSuccess(`บันทึกส่งตะกร้าคืนสวน ${count} ใบแล้ว`)
  }

  return (
    <div className="erp-page">
      <div className="erp-heading"><div><p className="eyebrow">คลังและล็อตส้ม</p><h2>ส่งออกและคืนตะกร้า</h2></div></div>
      {error && <p className="erp-error" role="alert">{error}</p>}
      {success && <p className="erp-success" role="status">{success}</p>}
      <div className="erp-grid">
        <form className="erp-card erp-form" onSubmit={submitOutbound}>
          <div className="erp-section-heading"><div><h2>บันทึกนำส้มออกนอกระบบ</h2><p>ตัดสต็อกจากล็อตเก่าก่อนด้วย FIFO</p></div></div>
          <div className="erp-form-grid">
            <div className="erp-field">
              <label htmlFor="outbound-grade">เบอร์ส้ม</label>
              <select id="outbound-grade" className="erp-input" value={grade} onChange={(event) => setGrade(event.target.value)}>
                {grades.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
              </select>
            </div>
            <div className="erp-field">
              <label htmlFor="outbound-quantity">น้ำหนัก (กก.)</label>
              <input id="outbound-quantity" className="erp-input" type="number" min="0.1" step="0.1" value={quantity} onChange={(event) => setQuantity(event.target.value)} required />
            </div>
            <div className="erp-field">
              <label htmlFor="outbound-recipient">ผู้รับ / ปลายทาง</label>
              <input id="outbound-recipient" className="erp-input" value={recipient} onChange={(event) => setRecipient(event.target.value)} />
            </div>
            <div className="erp-field">
              <label htmlFor="outbound-reason">เหตุผล</label>
              <input id="outbound-reason" className="erp-input" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="เช่น ใช้ภายใน / ตัวอย่างสินค้า" />
            </div>
          </div>
          <button className="primary-button" type="submit">บันทึกและตัดสต็อก</button>
        </form>

        <form className="erp-card erp-form" onSubmit={returnGardenBaskets}>
          <div className="erp-section-heading"><div><h2>ส่งตะกร้าคืนสวน</h2><p>ตัดยอดตะกร้าที่ค้างอยู่กับรถสวน</p></div></div>
          <p className="erp-stat-value">{truckBaskets?.quantityOutstanding || 0} ใบ</p>
          <span className="erp-muted">ยอดตะกร้าค้างของรถสวน</span>
          <div className="erp-field">
            <label htmlFor="return-garden-baskets">จำนวนที่ส่งคืน (ใบ)</label>
            <input id="return-garden-baskets" className="erp-input" type="number" min="1" max={truckBaskets?.quantityOutstanding || 0} step="1" value={basketQuantity} onChange={(event) => setBasketQuantity(event.target.value)} required />
          </div>
          <button className="secondary-button" type="submit" disabled={!truckBaskets?.quantityOutstanding}>ยืนยันส่งตะกร้าคืนสวน</button>
        </form>
      </div>

      <section className="erp-card">
        <div className="erp-section-heading"><div><h2>ประวัตินำส้มออกนอกระบบ</h2></div></div>
        {outboundRecords.length === 0 ? <p className="empty-state">ยังไม่มีรายการนำออก</p> : (
          <div className="erp-table-wrap">
            <table className="erp-table">
              <thead><tr><th>วันที่</th><th>เบอร์</th><th>ปลายทาง</th><th>เหตุผล</th><th>จำนวน</th><th>ต้นทุน</th></tr></thead>
              <tbody>{outboundRecords.map((record) => (
                <tr key={record.id}>
                  <td>{record.date}</td><td>{record.grade}</td><td>{record.recipient}</td>
                  <td>{record.reason || '—'}</td><td>{record.quantity} กก.</td>
                  <td>{formatCurrency(record.costOfGoods)} บาท</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

export default OutboundReturnView
