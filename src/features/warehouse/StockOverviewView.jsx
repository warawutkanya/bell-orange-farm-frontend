import { useState } from 'react'
import { getTodayDateKey } from '../../context/orangeFarmState.js'
import { useOrangeFarm } from '../../context/useOrangeFarm.js'
import '../erp.css'

function StockOverviewView({ role }) {
  const {
    orangeKgStock,
    boxStock,
    masterData,
    stockThresholds,
    baskets,
    setBaskets,
    setCustomers,
    basketMovements,
    addBasketMovement,
  } = useOrangeFarm()
  const [returnQty, setReturnQty] = useState({})
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const gradeLabels = masterData.orangeGrades.map((key) => ({
    key,
    label: key === 'juicing' ? 'ส้มคั้น' : `เบอร์ ${key}`,
  }))
  const boxLabels = masterData.boxTypes.map((key) => ({ key, label: key }))
  const canReceiveBaskets = role === 'admin'

  function recordBasketReturn(basket) {
    setError('')
    setSuccess('')
    const quantity = Number(returnQty[basket.id] || 1)
    if (!Number.isInteger(quantity) || quantity <= 0 || quantity > basket.quantityOutstanding) {
      setError(`จำนวนคืนต้องอยู่ระหว่าง 1 ถึง ${basket.quantityOutstanding} ใบ`)
      return
    }
    setBaskets((current) =>
      current.map((item) =>
        item.id === basket.id
          ? {
              ...item,
              quantityOutstanding: item.quantityOutstanding - quantity,
              lastMovement: getTodayDateKey(),
            }
          : item,
      ),
    )
    setCustomers((current) =>
      current.map((customer) =>
        customer.id === basket.customerId
          ? {
              ...customer,
              outstandingBaskets: Math.max(0, Number(customer.outstandingBaskets || 0) - quantity),
            }
          : customer,
      ),
    )
    addBasketMovement({
      id: `BM-${String(basketMovements.length + 1).padStart(3, '0')}`,
      basketId: basket.id,
      customer: basket.customer,
      type: 'return',
      quantity,
      date: getTodayDateKey(),
    })
    setReturnQty((current) => ({ ...current, [basket.id]: '' }))
    setSuccess(`บันทึกรับคืนตะกร้าจาก ${basket.customer} ${quantity} ใบแล้ว`)
  }

  const lowStockCount = gradeLabels.filter(
    ({ key }) => Number(orangeKgStock[key] || 0) <= Number(stockThresholds[key] || 0),
  ).length

  return (
    <div className="erp-page">
      <div className="erp-heading">
        <div>
          <p className="eyebrow">คลังและล็อตส้ม</p>
          <h2>ภาพรวมสต็อก</h2>
        </div>
        <span className="count-badge">ต่ำกว่าเกณฑ์ {lowStockCount} เบอร์</span>
      </div>

      <section>
        <div className="erp-section-heading">
          <div>
            <h2>ส้มสดคงเหลือ</h2>
            <p>เกณฑ์เตือนกำหนดจากค่าต่ำสุดของสต็อกแต่ละเบอร์</p>
          </div>
        </div>
        <div className="erp-grid">
          {gradeLabels.map(({ key, label }) => {
            const quantity = Number(orangeKgStock[key] || 0)
            const threshold = Number(stockThresholds[key] || 0)
            const level = quantity <= threshold / 2 ? 'danger' : quantity <= threshold ? 'warning' : ''
            return (
              <article className={`erp-card erp-stock-card ${level}`} key={key}>
                <h3>{label}</h3>
                <p className="erp-stat-value">{quantity.toLocaleString('th-TH')} กก.</p>
                <div
                  className={`erp-progress ${level}`}
                  role="meter"
                  aria-label={`ระดับสต็อก ${label}`}
                  aria-valuemin={0}
                  aria-valuemax={Math.max(threshold * 2, 1)}
                  aria-valuenow={Math.min(quantity, Math.max(threshold * 2, 1))}
                >
                  <span style={{ width: `${Math.min(100, quantity / Math.max(threshold * 2, 1) * 100)}%` }} />
                </div>
                <span className={level ? 'erp-note' : 'erp-muted'}>
                  {level ? 'สต็อกต่ำ โปรดวางแผนรับเข้า' : `เกณฑ์เตือน ${threshold} กก.`}
                </span>
              </article>
            )
          })}
        </div>
      </section>

      <section className="erp-card">
        <div className="erp-section-heading">
          <div>
            <h2>กล่องเปล่าคงเหลือ</h2>
            <p>จำนวนกล่องสำหรับตัดสต็อกคู่กับส้ม</p>
          </div>
        </div>
        <div className="erp-grid">
          {boxLabels.map(({ key, label }) => (
            <article className="erp-card" key={key}>
              <h3>{label}</h3>
              <p className="erp-stat-value">{Number(boxStock[key] || 0).toLocaleString('th-TH')} ใบ</p>
            </article>
          ))}
        </div>
      </section>

      <section className="erp-card">
        <div className="erp-section-heading">
          <div>
            <h2>ตะกร้าหมุนเวียนค้าง</h2>
            <p>ยอดค้างรายลูกค้าและรถสวน</p>
          </div>
          <span className="count-badge">{baskets.reduce((sum, item) => sum + item.quantityOutstanding, 0)} ใบ</span>
        </div>
        {error && <p className="erp-error" role="alert">{error}</p>}
        {success && <p className="erp-success" role="status">{success}</p>}
        {baskets.length === 0 ? (
          <p className="empty-state">ไม่มียอดตะกร้าค้าง</p>
        ) : (
          <div className="erp-table-wrap">
            <table className="erp-table">
              <thead>
                <tr><th>ลูกค้า / รถสวน</th><th>ค้าง (ใบ)</th><th>เคลื่อนไหวล่าสุด</th><th>{canReceiveBaskets ? 'รับคืน' : 'สิทธิ์'}</th></tr>
              </thead>
              <tbody>
                {baskets.map((basket) => (
                  <tr key={basket.id}>
                    <th scope="row">{basket.customer}</th>
                    <td>{basket.quantityOutstanding}</td>
                    <td>{basket.lastMovement}</td>
                    <td>
                      {canReceiveBaskets ? (
                        <div className="erp-inline">
                          <input
                            className="erp-input"
                            aria-label={`จำนวนตะกร้าคืนจาก ${basket.customer}`}
                            type="number"
                            min="1"
                            max={basket.quantityOutstanding}
                            value={returnQty[basket.id] ?? ''}
                            onChange={(event) =>
                              setReturnQty((current) => ({ ...current, [basket.id]: event.target.value }))
                            }
                          />
                          <button
                            className="secondary-button"
                            type="button"
                            disabled={basket.quantityOutstanding <= 0}
                            onClick={() => recordBasketReturn(basket)}
                          >
                            รับคืน
                          </button>
                        </div>
                      ) : 'ดูอย่างเดียว'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {basketMovements.length > 0 && (
          <p className="erp-muted">รายการรับคืนล่าสุด: {basketMovements[0].customer} · {basketMovements[0].quantity} ใบ</p>
        )}
      </section>
    </div>
  )
}

export default StockOverviewView
