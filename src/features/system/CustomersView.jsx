import { useOrangeFarm } from '../../context/useOrangeFarm.js'
import { formatCurrency } from '../orders/orderUtils.js'
import '../erp.css'

function CustomersView() {
  const { customers, baskets } = useOrangeFarm()

  return (
    <div className="erp-page">
      <div className="erp-heading">
        <div><p className="eyebrow">ลูกค้าและตั้งค่าระบบ</p><h2>ทะเบียนลูกค้า</h2></div>
        <span className="count-badge">{customers.length} ราย</span>
      </div>
      <section className="erp-card">
        <div className="erp-section-heading"><div><h2>ข้อมูลลูกค้าและประวัติซื้อ</h2><p>ยอดซื้อตลอดอายุและยอดตะกร้าค้างจากข้อมูลกลาง</p></div></div>
        <div className="erp-table-wrap">
          <table className="erp-table customers-table">
            <thead><tr><th>ลูกค้า</th><th>เบอร์โทร</th><th>ที่อยู่จัดส่ง</th><th>ยอดซื้อสะสม</th><th>บิลสะสม</th><th>ตะกร้าค้าง</th><th>ประวัติราคา</th></tr></thead>
            <tbody>{customers.map((customer) => {
              const outstanding = baskets
                .filter((basket) => basket.customerId === customer.id)
                .reduce((sum, basket) => sum + basket.quantityOutstanding, 0)
              return (
                <tr key={customer.id}>
                  <th scope="row">{customer.name}</th>
                  <td>{customer.phone}</td>
                  <td>{customer.address}</td>
                  <td>{formatCurrency(customer.lifetimeSales)} บาท</td>
                  <td>{customer.lifetimeOrders}</td>
                  <td>{outstanding} ใบ</td>
                  <td>
                    <details className="price-history-details">
                      <summary>ดูประวัติ ({customer.priceHistory?.length || 0})</summary>
                      {customer.priceHistory?.length ? (
                        <ul>
                          {customer.priceHistory.map((entry, index) => (
                            <li key={`${entry.lotId}-${entry.date}-${index}`}>
                              {entry.date} · {entry.channel} · {entry.product} · {formatCurrency(entry.unitPrice)} บาท · {entry.lotId}
                            </li>
                          ))}
                        </ul>
                      ) : <p>ยังไม่มีประวัติราคา</p>}
                    </details>
                  </td>
                </tr>
              )
            })}</tbody>
          </table>
        </div>
      </section>
    </div>
  )
}

export default CustomersView
