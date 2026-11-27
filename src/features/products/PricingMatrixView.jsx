import { useState } from 'react'
import { useOrangeFarm } from '../../context/useOrangeFarm.js'
import { adminRoles, requireRole } from '../../navigation/rolePermissions.js'
import { formatCurrency } from '../orders/orderUtils.js'
import '../erp.css'

function PricingMatrixView({ role }) {
  const { products, setProducts, salesChannels, setSalesChannels } = useOrangeFarm()
  const [newChannel, setNewChannel] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  function updatePrice(productId, channel, value) {
    setError('')
    if (!requireRole(role, adminRoles, setError)) {
      return
    }
    const price = value === '' ? '' : Number(value)
    setProducts((current) =>
      current.map((product) =>
        product.id === productId
          ? { ...product, prices: { ...product.prices, [channel]: price } }
          : product,
      ),
    )
    setSuccess('')
  }

  function addChannel(event) {
    event.preventDefault()
    setError('')
    if (!requireRole(role, adminRoles, setError)) {
      return
    }
    const channel = newChannel.trim()
    if (!channel) {
      setError('กรุณาระบุชื่อช่องทางขาย')
      return
    }
    if (salesChannels.some((item) => item.toLocaleLowerCase('th-TH') === channel.toLocaleLowerCase('th-TH'))) {
      setError('มีช่องทางขายชื่อนี้อยู่แล้ว')
      return
    }
    setError('')
    setSalesChannels((current) => [...current, channel])
    setProducts((current) =>
      current.map((product) => ({
        ...product,
        prices: {
          ...product.prices,
          [channel]: Number(product.prices?.[salesChannels[0]] || product.unitPrice || 0),
        },
      })),
    )
    setNewChannel('')
    setSuccess(`เพิ่มช่องทาง ${channel} แล้ว สามารถปรับราคาในตารางได้`)
  }

  return (
    <div className="erp-page">
      <div className="erp-heading">
        <div><p className="eyebrow">สินค้าและราคา</p><h2>เมทริกซ์ราคาขาย</h2></div>
        <span className="count-badge">{salesChannels.length} ช่องทาง</span>
      </div>
      <form className="erp-card erp-inline" onSubmit={addChannel}>
        <label className="erp-field" htmlFor="new-sales-channel">
          เพิ่มช่องทางขาย
          <input id="new-sales-channel" className="erp-input" value={newChannel} onChange={(event) => setNewChannel(event.target.value)} placeholder="เช่น Shopee" />
        </label>
        <button className="secondary-button" type="submit">เพิ่มช่องทาง</button>
      </form>
      {error && <p className="erp-error" role="alert">{error}</p>}
      {success && <p className="erp-success" role="status">{success}</p>}
      <section className="erp-card">
        <div className="erp-section-heading"><div><h2>ราคาต่อหน่วย แยกตามช่องทาง</h2><p>แก้ไขราคาแล้วข้อมูลจะพร้อมใช้ในหน้ารับออเดอร์ทันที</p></div></div>
        <div className="erp-table-wrap">
          <table className="erp-table pricing-matrix">
            <thead><tr><th>สินค้า</th>{salesChannels.map((channel) => <th key={channel}>{channel}</th>)}</tr></thead>
            <tbody>{products.map((product) => (
              <tr key={product.id}>
                <th scope="row">{product.name}<small>{product.unit}</small></th>
                {salesChannels.map((channel) => (
                  <td key={channel}>
                    <label className="pricing-cell">
                      <span className="visually-hidden">{`ราคา ${product.name} - ${channel}`}</span>
                      <input
                        className="erp-input erp-price-input"
                        type="number"
                        min="0"
                        step="0.01"
                        value={product.prices?.[channel] ?? ''}
                        onChange={(event) => updatePrice(product.id, channel, event.target.value)}
                      />
                      <small>บาท</small>
                    </label>
                  </td>
                ))}
              </tr>
            ))}</tbody>
          </table>
        </div>
        {products.length === 0 && <p className="empty-state">ยังไม่มีสินค้า</p>}
        <p className="erp-muted">ราคาตัวอย่างปัจจุบัน: {formatCurrency(products[0]?.prices?.[salesChannels[0]] || 0)} บาท</p>
      </section>
    </div>
  )
}

export default PricingMatrixView
