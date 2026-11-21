import { useState } from 'react'
import { getTodayDateKey } from '../../context/orangeFarmState.js'
import { useOrangeFarm } from '../../context/useOrangeFarm.js'
import OrderTable from './OrderTable.jsx'
import './orders.css'

function OrderArchiveView() {
  const { orders } = useOrangeFarm()
  const [period, setPeriod] = useState('day')
  const [selectedDate, setSelectedDate] = useState(getTodayDateKey())
  const [selectedMonth, setSelectedMonth] = useState(getTodayDateKey().slice(0, 7))
  const [selectedYear, setSelectedYear] = useState(getTodayDateKey().slice(0, 4))

  const archivedOrders = orders
    .filter((order) => {
      if (period === 'day') {
        return order.date === selectedDate
      }
      if (period === 'month') {
        return order.date?.startsWith(selectedMonth)
      }
      return order.date?.startsWith(selectedYear)
    })
    .sort((first, second) => second.date.localeCompare(first.date))

  return (
    <div className="orders-page">
      <div className="orders-page-heading">
        <div>
          <p className="eyebrow">ออเดอร์และเคลม</p>
          <h2>ประวัติบิลย้อนหลัง</h2>
        </div>
        <span className="count-badge">{archivedOrders.length} บิล</span>
      </div>
      <section className="records-section">
        <div className="archive-filters">
          <div className="orders-field">
            <label htmlFor="archive-period">ค้นหาตามช่วงเวลา</label>
            <select
              id="archive-period"
              className="orders-input"
              value={period}
              onChange={(event) => setPeriod(event.target.value)}
            >
              <option value="day">รายวัน</option>
              <option value="month">รายเดือน</option>
              <option value="year">รายปี</option>
            </select>
          </div>
          {period === 'day' && (
            <div className="orders-field">
              <label htmlFor="archive-date">วันที่</label>
              <input
                id="archive-date"
                className="orders-input"
                type="date"
                value={selectedDate}
                onChange={(event) => setSelectedDate(event.target.value)}
              />
            </div>
          )}
          {period === 'month' && (
            <div className="orders-field">
              <label htmlFor="archive-month">เดือน</label>
              <input
                id="archive-month"
                className="orders-input"
                type="month"
                value={selectedMonth}
                onChange={(event) => setSelectedMonth(event.target.value)}
              />
            </div>
          )}
          {period === 'year' && (
            <div className="orders-field">
              <label htmlFor="archive-year">ปี ค.ศ.</label>
              <input
                id="archive-year"
                className="orders-input"
                type="number"
                min="2000"
                max="2100"
                value={selectedYear}
                onChange={(event) => setSelectedYear(event.target.value)}
              />
            </div>
          )}
        </div>
        <OrderTable orders={archivedOrders} />
      </section>
    </div>
  )
}

export default OrderArchiveView
