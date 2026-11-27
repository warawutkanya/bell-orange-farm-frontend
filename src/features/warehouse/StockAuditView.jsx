import { useMemo, useState } from 'react'
import { getTodayDateKey } from '../../context/orangeFarmState.js'
import { useOrangeFarm } from '../../context/useOrangeFarm.js'
import { adminRoles, requireRole } from '../../navigation/rolePermissions.js'
import { formatCurrency, reserveOrderStock } from '../orders/orderUtils.js'
import { addDaysToDateKey, getAverageLotCost } from './warehouseUtils.js'
import '../erp.css'

function StockAuditView({ role }) {
  const {
    stockLots,
    orangeKgStock,
    boxStock,
    masterData,
    setStockLots,
    setOrangeKgStock,
    setBoxStock,
    auditLogs,
    addAuditLog,
  } = useOrangeFarm()
  const [stockType, setStockType] = useState('orange')
  const [stockKey, setStockKey] = useState('3')
  const [actualQuantity, setActualQuantity] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const orangeGrades = masterData.orangeGrades.map((key) => ({
    key,
    label: key === 'juicing' ? 'ส้มคั้น' : `ส้มเบอร์ ${key}`,
  }))

  const options = stockType === 'orange'
    ? orangeGrades
    : (masterData.boxTypes || []).map((key) => ({
        key,
        label: key.startsWith('กล่อง') || key.startsWith('กิ๊ฟเซ็ต') ? key : `กล่อง ${key}`,
      }))
  const systemQuantity = stockType === 'orange'
    ? Number(orangeKgStock[stockKey] || 0)
    : Number(boxStock[stockKey] || 0)
  const unitCost = useMemo(
    () =>
      stockType === 'orange'
        ? getAverageLotCost(stockLots, stockKey)
        : Number(masterData.boxCosts?.[stockKey] || 0),
    [stockType, stockKey, stockLots, masterData.boxCosts],
  )
  const actual = actualQuantity === '' ? systemQuantity : Number(actualQuantity)
  const difference = Number.isFinite(actual) ? actual - systemQuantity : 0
  const differenceValue = difference * unitCost

  function submitAudit(event) {
    event.preventDefault()
    setError('')
    setSuccess('')
    if (!requireRole(role, adminRoles, setError)) {
      return
    }
    const count = Number(actualQuantity)
    if (
      !Number.isFinite(count) ||
      count < 0 ||
      (stockType === 'box' && !Number.isInteger(count))
    ) {
      setError(stockType === 'box' ? 'จำนวนกล่องต้องเป็นจำนวนเต็มตั้งแต่ 0 ขึ้นไป' : 'กรุณาระบุจำนวนที่นับได้ตั้งแต่ 0 ขึ้นไป')
      return
    }
    const diff = count - systemQuantity
    const date = getTodayDateKey()
    const entry = {
      id: `AU-${String(auditLogs.length + 1).padStart(3, '0')}`,
      type: stockType,
      stockKey,
      label: options.find((option) => option.key === stockKey)?.label || stockKey,
      systemQuantity,
      actualQuantity: count,
      difference: diff,
      unitCost,
      differenceValue: diff * unitCost,
      date,
    }

    try {
      if (stockType === 'orange' && diff < 0) {
        const nextStock = reserveOrderStock(
          [{ grade: stockKey, quantity: Math.abs(diff), kgPerUnit: 1 }],
          stockLots,
          orangeKgStock,
          boxStock,
        )
        setStockLots(nextStock.stockLots)
        setOrangeKgStock(nextStock.orangeKgStock)
      } else if (stockType === 'orange' && diff > 0) {
        const lotId = `LOT-AU-${entry.id}`
        setStockLots((current) => [
          ...current,
          {
            id: lotId,
            source: 'ปรับยอดตรวจนับ',
            receivedAt: date,
            expiresAt: addDaysToDateKey(date, 10),
            receivedKg: diff,
            remainingKg: diff,
            remainingKgByGrade: { [stockKey]: diff },
            costPerKg: unitCost,
          },
        ])
        setOrangeKgStock((current) => ({ ...current, [stockKey]: count }))
      } else if (stockType === 'box') {
        setBoxStock((current) => ({ ...current, [stockKey]: count }))
      }
      addAuditLog(entry)
      setActualQuantity('')
      setSuccess(`บันทึกผลตรวจนับ ${entry.label} แล้ว`)
    } catch (auditError) {
      setError(auditError instanceof Error ? auditError.message : 'ปรับยอดสต็อกไม่สำเร็จ')
    }
  }

  return (
    <div className="erp-page">
      <div className="erp-heading"><div><p className="eyebrow">คลังและล็อตส้ม</p><h2>ตรวจนับสต็อก</h2></div></div>
      <form className="erp-card erp-form" onSubmit={submitAudit}>
        <div className="erp-section-heading"><div><h2>เทียบยอดนับจริงกับระบบ</h2><p>เมื่อบันทึก ระบบจะปรับยอดคงเหลือและเก็บประวัติ</p></div></div>
        <div className="erp-form-grid">
          <div className="erp-field">
            <label htmlFor="audit-type">หมวดสต็อก</label>
            <select
              id="audit-type"
              className="erp-input"
              value={stockType}
              onChange={(event) => {
                const nextType = event.target.value
                setStockType(nextType)
                setStockKey(nextType === 'orange' ? '3' : masterData.boxTypes[0])
              }}
            >
              <option value="orange">ส้มสด (กก.)</option>
              <option value="box">กล่องเปล่า (ใบ)</option>
            </select>
          </div>
          <div className="erp-field">
            <label htmlFor="audit-key">รายการ</label>
            <select id="audit-key" className="erp-input" value={stockKey} onChange={(event) => setStockKey(event.target.value)}>
              {options.map((option) => <option key={option.key} value={option.key}>{option.label}</option>)}
            </select>
          </div>
          <div className="erp-field">
            <label>ยอดในระบบ</label>
            <input className="erp-input" value={`${systemQuantity} ${stockType === 'orange' ? 'กก.' : 'ใบ'}`} readOnly />
          </div>
          <div className="erp-field">
            <label htmlFor="audit-actual">ยอดนับจริง</label>
            <input id="audit-actual" className="erp-input" type="number" min="0" step={stockType === 'orange' ? '0.1' : '1'} value={actualQuantity} onChange={(event) => setActualQuantity(event.target.value)} required />
          </div>
        </div>
        <div className="erp-grid">
          <article className="erp-card"><span className="erp-muted">ผลต่างจำนวน (Diff Qty)</span><p className="erp-stat-value">{difference > 0 ? '+' : ''}{difference.toLocaleString('th-TH')} {stockType === 'orange' ? 'กก.' : 'ใบ'}</p></article>
          <article className="erp-card"><span className="erp-muted">ผลต่างมูลค่า (Diff Baht)</span><p className="erp-stat-value">{differenceValue > 0 ? '+' : ''}{formatCurrency(differenceValue)} บาท</p></article>
        </div>
        {error && <p className="erp-error" role="alert">{error}</p>}
        {success && <p className="erp-success" role="status">{success}</p>}
        <button className="primary-button" type="submit">บันทึกผลตรวจนับ</button>
      </form>
      <section className="erp-card">
        <div className="erp-section-heading"><div><h2>ประวัติ Audit Log</h2></div></div>
        {auditLogs.length === 0 ? <p className="empty-state">ยังไม่มีประวัติตรวจนับ</p> : (
          <div className="erp-table-wrap">
            <table className="erp-table">
              <thead><tr><th>วันที่</th><th>รายการ</th><th>ยอดระบบ</th><th>ยอดจริง</th><th>Diff Qty</th><th>Diff Baht</th></tr></thead>
              <tbody>{auditLogs.map((entry) => (
                <tr key={entry.id}>
                  <td>{entry.date}</td><td>{entry.label}</td>
                  <td>{entry.systemQuantity}</td><td>{entry.actualQuantity}</td>
                  <td>{entry.difference > 0 ? '+' : ''}{entry.difference}</td>
                  <td>{entry.differenceValue > 0 ? '+' : ''}{formatCurrency(entry.differenceValue)} บาท</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

export default StockAuditView
