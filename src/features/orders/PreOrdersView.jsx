import { useState } from 'react'
import { useOrangeFarm } from '../../context/useOrangeFarm.js'
import { formatCurrency, reserveOrderStock } from './orderUtils.js'
import './orders.css'

function PreOrdersView() {
  const {
    orders,
    setOrders,
    stockLots,
    orangeKgStock,
    boxStock,
    setStockLots,
    setOrangeKgStock,
    setBoxStock,
  } = useOrangeFarm()
  const [activeTab, setActiveTab] = useState('waiting')
  const [error, setError] = useState('')
  const waitingOrders = orders.filter((order) => order.preOrder && !order.allocated)
  const allocatedOrders = orders.filter((order) => order.preOrder && order.allocated)
  const visibleOrders = activeTab === 'waiting' ? waitingOrders : allocatedOrders

  function allocateOrder(order) {
    setError('')
    try {
      if (!order.items?.length) {
        throw new Error(`บิล ${order.id} ไม่มีรายละเอียดสินค้า จึงจัดสรรสต็อกไม่ได้`)
      }
      const stock = reserveOrderStock(order.items, stockLots, orangeKgStock, boxStock)
      setStockLots(stock.stockLots)
      setOrangeKgStock(stock.orangeKgStock)
      setBoxStock(stock.boxStock)
      setOrders((currentOrders) =>
        currentOrders.map((current) =>
          current.id === order.id
            ? {
                ...current,
                allocated: true,
                status: 'packing',
                costOfGoods: stock.costOfGoods,
                stockReservation: stock.stockReservation,
              }
            : current,
        ),
      )
    } catch (allocationError) {
      setError(
        allocationError instanceof Error
          ? allocationError.message
          : 'จัดสรรสต็อกไม่สำเร็จ',
      )
    }
  }

  return (
    <div className="orders-page">
      <div className="orders-page-heading">
        <div>
          <p className="eyebrow">ออเดอร์และเคลม</p>
          <h2>พรีออเดอร์</h2>
        </div>
        <span className="count-badge">{waitingOrders.length + allocatedOrders.length} บิล</span>
      </div>
      <div className="orders-tabs" role="tablist" aria-label="สถานะพรีออเดอร์">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'waiting'}
          className={activeTab === 'waiting' ? 'active' : ''}
          onClick={() => setActiveTab('waiting')}
        >
          รอรอบตัดส้ม ({waitingOrders.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'allocated'}
          className={activeTab === 'allocated' ? 'active' : ''}
          onClick={() => setActiveTab('allocated')}
        >
          จัดสรรสต็อกแล้ว ({allocatedOrders.length})
        </button>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      {visibleOrders.length === 0 ? (
        <p className="empty-state">ไม่มีพรีออเดอร์ในรายการนี้</p>
      ) : (
        <section className="preorder-list">
          {visibleOrders.map((order) => (
            <article className="preorder-card" key={order.id}>
              <div className="preorder-card-heading">
                <div>
                  <strong>{order.id}</strong>
                  <span>{order.customer} · {order.date}</span>
                </div>
                <span className={`orders-status orders-status-${order.allocated ? 'ready' : 'preorder'}`}>
                  {order.allocated ? 'จัดสรรแล้ว' : 'รอจัดสรร'}
                </span>
              </div>
              <p>{order.items?.map((item) => `${item.name} ${item.quantity} ${item.unit}`).join(', ') || 'ไม่มีรายละเอียดสินค้า'}</p>
              <div className="preorder-card-footer">
                <span>
                  ยอด {formatCurrency(order.totalAmount)} บาท · มัดจำ {formatCurrency(order.deposit)} บาท
                  · คงเหลือ {formatCurrency(order.remainingDue)} บาท
                </span>
                {!order.allocated && (
                  <button
                    className="primary-button"
                    type="button"
                    onClick={() => allocateOrder(order)}
                  >
                    จัดสรรสต็อก (FIFO)
                  </button>
                )}
              </div>
            </article>
          ))}
        </section>
      )}
    </div>
  )
}

export default PreOrdersView
