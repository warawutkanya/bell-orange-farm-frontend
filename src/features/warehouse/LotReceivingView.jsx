import { useState } from 'react'
import { getTodayDateKey } from '../../context/orangeFarmState.js'
import { useOrangeFarm } from '../../context/useOrangeFarm.js'
import { adminRoles, requireRole } from '../../navigation/rolePermissions.js'
import { formatCurrency } from '../orders/orderUtils.js'
import { addDaysToDateKey } from './warehouseUtils.js'
import '../erp.css'

function LotReceivingView({ role }) {
  const {
    stockLots,
    setStockLots,
    setOrangeKgStock,
    masterData,
    setBaskets,
    receivingRecords,
    addReceivingRecord,
    payables,
    setPayables,
  } = useOrangeFarm()
  const [source, setSource] = useState('สวนเราเอง')
  const [quantities, setQuantities] = useState({})
  const [costByGrade, setCostByGrade] = useState({})
  const [basketCount, setBasketCount] = useState(0)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const gradeFields = masterData.orangeGrades.map((key) => ({
    key,
    label: key === 'juicing' ? 'ส้มคั้น' : `เบอร์ ${key}`,
  }))

  const ownLots = stockLots.filter((lot) => lot.source === 'สวนเราเอง')
  const ownKg = ownLots.reduce((sum, lot) => sum + Number(lot.receivedKg || 0), 0)
  const averageOwnCost =
    ownKg > 0
      ? ownLots.reduce(
          (sum, lot) => sum + Number(lot.receivedKg || 0) * Number(lot.costPerKg || 0),
          0,
        ) / ownKg
      : 26.5
  const totalKg = gradeFields.reduce((sum, grade) => sum + Number(quantities[grade.key] || 0), 0)
  const totalCost = gradeFields.reduce((sum, grade) => {
    const quantity = Number(quantities[grade.key] || 0)
    const cost = source === 'สวนเราเอง' ? averageOwnCost : Number(costByGrade[grade.key] || 0)
    return sum + quantity * cost
  }, 0)

  function submitReceiving(event) {
    event.preventDefault()
    setError('')
    setSuccess('')
    if (!requireRole(role, adminRoles, setError)) {
      return
    }
    if (totalKg <= 0) {
      setError('กรุณาระบุจำนวนส้มที่รับเข้าอย่างน้อย 1 เบอร์')
      return
    }
    if (
      gradeFields.some(({ key }) => {
        const quantity = Number(quantities[key] || 0)
        return !Number.isFinite(quantity) || quantity < 0
      })
    ) {
      setError('จำนวนรับเข้าต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป')
      return
    }
    const basketTotal = Number(basketCount)
    if (!Number.isInteger(basketTotal) || basketTotal < 0) {
      setError('จำนวนตะกร้าต้องเป็นจำนวนเต็มตั้งแต่ 0 ขึ้นไป')
      return
    }
    const missingCost = gradeFields.find(({ key }) => {
      if (Number(quantities[key] || 0) <= 0) {
        return false
      }
      const cost = source === 'สวนเราเอง' ? averageOwnCost : Number(costByGrade[key] || 0)
      return !Number.isFinite(cost) || cost <= 0
    })
    if (missingCost) {
      setError(`กรุณาระบุต้นทุนของส้ม${missingCost.label}`)
      return
    }
    const today = getTodayDateKey()
    const lotId = `LOT-${today.replace(/-/g, '')}-R${receivingRecords.length + 1}`
    const remainingKgByGrade = Object.fromEntries(
      gradeFields.map(({ key }) => [key, Number(quantities[key] || 0)]),
    )
    const lot = {
      id: lotId,
      source,
      receivedAt: today,
      expiresAt: addDaysToDateKey(today, 10),
      receivedKg: totalKg,
      remainingKg: totalKg,
      remainingKgByGrade,
      basketCount: basketTotal,
      ...(source === 'สวนเราเอง'
        ? { costPerKg: averageOwnCost }
        : {
            costByGrade: Object.fromEntries(
              gradeFields.map(({ key }) => [key, Number(costByGrade[key] || 0)]),
            ),
          }),
    }

    setStockLots((current) => [...current, lot])
    setOrangeKgStock((current) => {
      const next = { ...current }
      for (const { key } of gradeFields) {
        next[key] = Number(next[key] || 0) + remainingKgByGrade[key]
      }
      return next
    })
    if (basketTotal > 0) {
      setBaskets((current) => {
        const found = current.some((basket) => basket.id === 'BASKET-004')
        return found
          ? current.map((basket) =>
              basket.id === 'BASKET-004'
                ? {
                    ...basket,
                    quantityOutstanding: basket.quantityOutstanding + basketTotal,
                    lastMovement: today,
                  }
                : basket,
            )
          : [
              ...current,
              {
                id: 'BASKET-004',
                customerId: 'ORCHARD-TRUCK',
                customer: 'รถสวน',
                quantityOutstanding: basketTotal,
                lastMovement: today,
              },
            ]
      })
    }
    addReceivingRecord({
      id: `RC-${String(receivingRecords.length + 1).padStart(3, '0')}`,
      lotId,
      source,
      receivedKg: totalKg,
      cost: totalCost,
      basketCount: basketTotal,
      date: today,
    })
    if (source === 'แผงนอก') {
      setPayables((current) => [
        {
          id: `AP-RC-${String(payables.length + 1).padStart(3, '0')}`,
          type: 'ผลส้ม',
          supplier: source,
          description: `รับส้มล็อต ${lotId}`,
          amount: totalCost,
          date: today,
          dueDate: addDaysToDateKey(today, 7),
          paid: false,
        },
        ...current,
      ])
    }
    setQuantities({})
    setCostByGrade({})
    setBasketCount(0)
    setSuccess(`รับส้มเข้า ${lotId} แล้ว · หมดอายุ ${lot.expiresAt}`)
  }

  return (
    <div className="erp-page">
      <div className="erp-heading">
        <div><p className="eyebrow">คลังและล็อตส้ม</p><h2>รับส้มเข้าคลัง</h2></div>
        <span className="count-badge">{stockLots.length} ล็อต</span>
      </div>
      <form className="erp-card erp-form" onSubmit={submitReceiving}>
        <div className="erp-section-heading">
          <div><h2>บันทึกรับส้มตามล็อต</h2><p>ระบบกำหนดอายุส้ม 10 วันและบันทึกลำดับล็อตสำหรับ FIFO</p></div>
        </div>
        <fieldset className="orders-fieldset">
          <legend>แหล่งที่มาและต้นทุน</legend>
          <label className="orders-choice">
            <input type="radio" name="receiving-source" checked={source === 'สวนเราเอง'} onChange={() => setSource('สวนเราเอง')} />
            สวนเราเอง · ต้นทุนเฉลี่ย {formatCurrency(averageOwnCost)} บาท/กก.
          </label>
          <label className="orders-choice">
            <input type="radio" name="receiving-source" checked={source === 'แผงนอก'} onChange={() => setSource('แผงนอก')} />
            ซื้อแผงนอก · กำหนดต้นทุนแยกเบอร์
          </label>
        </fieldset>
        <div className="erp-table-wrap">
          <table className="erp-table">
            <thead><tr><th>เบอร์ส้ม</th><th>จำนวนรับ (กก.)</th>{source === 'แผงนอก' && <th>ต้นทุน (บาท/กก.)</th>}</tr></thead>
            <tbody>
              {gradeFields.map(({ key, label }) => (
                <tr key={key}>
                  <th scope="row">{label}</th>
                  <td>
                    <input
                      className="erp-input"
                      aria-label={`จำนวนรับ ${label}`}
                      type="number"
                      min="0"
                      step="0.1"
                      value={quantities[key] || ''}
                      onChange={(event) => setQuantities((current) => ({ ...current, [key]: event.target.value }))}
                    />
                  </td>
                  {source === 'แผงนอก' && (
                    <td>
                      <input
                        className="erp-input"
                        aria-label={`ต้นทุน ${label}`}
                        type="number"
                        min="0"
                        step="0.01"
                        value={costByGrade[key] || ''}
                        onChange={(event) => setCostByGrade((current) => ({ ...current, [key]: event.target.value }))}
                      />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="erp-form-grid">
          <div className="erp-field">
            <label htmlFor="receiving-baskets">ตะกร้าที่ติดมากับรถสวน (ใบ)</label>
            <input id="receiving-baskets" className="erp-input" type="number" min="0" step="1" value={basketCount} onChange={(event) => setBasketCount(event.target.value)} />
          </div>
          <div className="erp-field">
            <label>วันหมดอายุ</label>
            <input className="erp-input" value={addDaysToDateKey(getTodayDateKey(), 10)} readOnly />
          </div>
        </div>
        <div className="erp-inline">
          <strong>รับรวม {totalKg.toLocaleString('th-TH')} กก.</strong>
          <span>ต้นทุนรวมประมาณ {formatCurrency(totalCost)} บาท</span>
        </div>
        {error && <p className="erp-error" role="alert">{error}</p>}
        {success && <p className="erp-success" role="status">{success}</p>}
        <button className="primary-button" type="submit">บันทึกรับส้มเข้าคลัง</button>
      </form>

      <section className="erp-card">
        <div className="erp-section-heading"><div><h2>ประวัติรับเข้า</h2></div></div>
        {receivingRecords.length === 0 ? <p className="empty-state">ยังไม่มีรายการรับเข้า</p> : (
          <div className="erp-table-wrap">
            <table className="erp-table">
              <thead><tr><th>วันที่</th><th>ล็อต</th><th>แหล่งที่มา</th><th>รับเข้า</th><th>ตะกร้ารถสวน</th><th>ต้นทุน</th></tr></thead>
              <tbody>
                {receivingRecords.map((record) => (
                  <tr key={record.id}>
                    <td>{record.date}</td><td>{record.lotId}</td><td>{record.source}</td>
                    <td>{record.receivedKg} กก.</td><td>{record.basketCount} ใบ</td><td>{formatCurrency(record.cost)} บาท</td>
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

export default LotReceivingView
