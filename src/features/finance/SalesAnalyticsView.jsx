import { useMemo, useState } from 'react'
import { getTodayDateKey } from '../../context/orangeFarmState.js'
import { useOrangeFarm } from '../../context/useOrangeFarm.js'
import { calculateBoxCost, formatCurrency } from '../orders/orderUtils.js'
import { getCashBasisRevenue } from './salesAnalytics.js'
import '../erp.css'

function SalesAnalyticsView() {
  const { orders, claims, salesChannels, masterData } = useOrangeFarm()
  const [month, setMonth] = useState(getTodayDateKey().slice(0, 7))
  const monthOrders = orders.filter(
    (order) =>
      order.date?.startsWith(month) &&
      !order.transferOrder &&
      (!order.preOrder || order.allocated) &&
      order.status !== 'cancelled',
  )
  const metrics = useMemo(() => {
    const sales = monthOrders.reduce(
      (sum, order) => sum + getCashBasisRevenue(order, claims),
      0,
    )
    const cost = monthOrders.reduce(
      (sum, order) =>
        sum +
        Number(order.costOfGoods || 0) +
        Number(order.boxCostOfGoods ?? calculateBoxCost(order.items || [], masterData.boxCosts)),
      0,
    )
    return { sales, cost, profit: sales - cost }
  }, [claims, monthOrders, masterData.boxCosts])

  const channelSales = salesChannels.map((channel) => ({
    channel,
    sales: monthOrders
      .filter((order) => order.channel === channel)
      .reduce((sum, order) => sum + getCashBasisRevenue(order, claims), 0),
  }))
  const maxChannelSales = Math.max(1, ...channelSales.map((item) => item.sales))
  const branchSales = monthOrders
    .filter((order) => order.channel === 'ราดหน้า' || order.customer?.includes('ราดหน้า'))
    .reduce((groups, order) => {
      const branch = order.customer || 'สาขาร้านราดหน้า'
      groups[branch] = (groups[branch] || 0) + getCashBasisRevenue(order, claims)
      return groups
    }, {})

  return (
    <div className="erp-page">
      <div className="erp-heading">
        <div><p className="eyebrow">บัญชีและยอดขาย</p><h2>วิเคราะห์ยอดขาย</h2></div>
        <label className="erp-field" htmlFor="analytics-month">ช่วงรายงาน
          <input id="analytics-month" className="erp-input" type="month" value={month} onChange={(event) => setMonth(event.target.value)} />
        </label>
      </div>
      <div className="erp-grid">
        <article className="erp-card"><span className="erp-muted">ยอดขายรวม</span><p className="erp-stat-value">{formatCurrency(metrics.sales)} บาท</p></article>
        <article className="erp-card"><span className="erp-muted">ต้นทุนจริงตามล็อต FIFO</span><p className="erp-stat-value">{formatCurrency(metrics.cost)} บาท</p></article>
        <article className="erp-card"><span className="erp-muted">กำไรขั้นต้น</span><p className="erp-stat-value">{formatCurrency(metrics.profit)} บาท</p></article>
        <article className="erp-card"><span className="erp-muted">บิลในช่วงรายงาน</span><p className="erp-stat-value">{monthOrders.length} บิล</p></article>
      </div>
      <section className="erp-card">
        <div className="erp-section-heading"><div><h2>สัดส่วนยอดขายตามช่องทาง</h2><p>คำนวณจากยอดที่รับเงินจริงในช่วงที่เลือก</p></div></div>
        <div className="channel-sales-list">
          {channelSales.map((item) => (
            <div className="channel-sales-row" key={item.channel}>
              <div><strong>{item.channel}</strong><span>{formatCurrency(item.sales)} บาท</span></div>
              <div className="erp-progress" role="meter" aria-label={`ยอดขาย ${item.channel}`} aria-valuemin={0} aria-valuemax={maxChannelSales} aria-valuenow={item.sales}>
                <span style={{ width: `${item.sales / maxChannelSales * 100}%` }} />
              </div>
            </div>
          ))}
        </div>
      </section>
      <section className="erp-card">
        <div className="erp-section-heading"><div><h2>ยอดขายรายสาขาร้านราดหน้า</h2></div></div>
        {Object.keys(branchSales).length === 0 ? <p className="empty-state">ไม่มีรายการขายสาขาร้านราดหน้าในช่วงนี้</p> : (
          <div className="erp-table-wrap">
            <table className="erp-table">
              <thead><tr><th>สาขา / ลูกค้า</th><th>ยอดขาย</th></tr></thead>
              <tbody>{Object.entries(branchSales).map(([branch, sales]) => (
                <tr key={branch}><th scope="row">{branch}</th><td>{formatCurrency(sales)} บาท</td></tr>
              ))}</tbody>
              <tfoot><tr><th>รวม</th><td>{formatCurrency(Object.values(branchSales).reduce((sum, sales) => sum + sales, 0))} บาท</td></tr></tfoot>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

export default SalesAnalyticsView
