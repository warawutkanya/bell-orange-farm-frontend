import { useOrangeFarm } from '../../context/useOrangeFarm.js'
import { formatCurrency } from '../orders/orderUtils.js'
import '../erp.css'

function ProductCatalogView() {
  const { products, salesChannels, boxStock } = useOrangeFarm()

  function getOrangeBinding(product) {
    if (product.gradeAllocations) {
      return `คละเบอร์ ${Object.keys(product.gradeAllocations).join(', ')}`
    }
    return product.grade ? `เบอร์ ${product.grade}` : 'ไม่ผูกเบอร์'
  }

  return (
    <div className="erp-page">
      <div className="erp-heading">
        <div><p className="eyebrow">สินค้าและราคา</p><h2>แคตตาล็อกสินค้า</h2></div>
        <span className="count-badge">{products.length} รายการ</span>
      </div>
      {products.length === 0 ? (
        <p className="empty-state">ยังไม่มีสินค้า กรุณาสร้างสินค้าในหน้าสร้างสินค้า</p>
      ) : (
        <div className="erp-grid">
          {products.map((product) => (
            <article className="erp-card product-catalog-card" key={product.id}>
              <div className="erp-section-heading">
                <div>
                  <h2>{product.name}</h2>
                  <p>{product.unit} · {getOrangeBinding(product)}</p>
                </div>
                <span className="count-badge">{product.format}</span>
              </div>
              <dl className="product-binding-list">
                <div>
                  <dt>ส้มที่ใช้</dt>
                  <dd>{product.kgPerUnit} กก. / {product.unit}{product.gradeAllocations ? ' (คละสัดส่วน)' : ''}</dd>
                </div>
                <div>
                  <dt>กล่องเปล่า</dt>
                  <dd>{product.boxStockKey || 'ไม่ใช้กล่อง'}{product.boxStockKey ? ` · คงเหลือ ${boxStock[product.boxStockKey] || 0} ใบ` : ''}</dd>
                </div>
              </dl>
              <div className="product-price-list">
                {salesChannels.map((channel) => (
                  <div key={channel}>
                    <span>{channel}</span>
                    <strong>{formatCurrency(product.prices?.[channel] ?? product.unitPrice ?? 0)} บาท</strong>
                  </div>
                ))}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}

export default ProductCatalogView
