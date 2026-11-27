import { useState } from 'react'
import { getTodayDateKey } from '../../context/orangeFarmState.js'
import { useOrangeFarm } from '../../context/useOrangeFarm.js'
import { adminRoles, requireRole } from '../../navigation/rolePermissions.js'
import {
  formatCurrency,
  reserveOrderStock,
  restoreReservedOrderStock,
} from './orderUtils.js'
import './orders.css'

function PreOrdersView({ role }) {
  const {
    orders,
    setOrders,
    cancelOrder: cancelOrderRecord,
    stockLots,
    orangeKgStock,
    boxStock,
    setStockLots,
    setOrangeKgStock,
    setBoxStock,
    setCustomers,
    baskets,
    setBaskets,
    basketMovements,
    addBasketMovement,
  } = useOrangeFarm()
  const [activeTab, setActiveTab] = useState('waiting')
  const [error, setError] = useState('')
  const waitingOrders = orders.filter(
    (order) => order.preOrder && !order.allocated && order.status !== 'cancelled',
  )
  const allocatedOrders = orders.filter(
    (order) => order.preOrder && order.allocated && order.status !== 'cancelled',
  )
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

  function cancelPreOrder(order) {
    setError('')
    if (!requireRole(role, adminRoles, setError)) {
      return
    }
    if (order.status === 'sent' || order.status === 'cancelled') {
      setError('ยกเลิกบิลนี้ไม่ได้ เนื่องจากส่งแล้วหรือถูกยกเลิกแล้ว')
      return
    }
    if (!window.confirm(`ยืนยันยกเลิกพรีออเดอร์ ${order.id} และคืนสต็อกหรือไม่?`)) {
      return
    }

    try {
      if (order.allocated) {
        const restored = restoreReservedOrderStock(
          order,
          stockLots,
          orangeKgStock,
          boxStock,
        )
        setStockLots(restored.stockLots)
        setOrangeKgStock(restored.orangeKgStock)
        setBoxStock(restored.boxStock)
      }

      const basketQuantity = Number(order.basketCount || 0)
      const basket = baskets.find((item) => item.customerId === order.customerId)
      let returnedQuantity = 0
      if (basketQuantity > 0 && basket) {
        returnedQuantity = Math.min(basketQuantity, Number(basket.quantityOutstanding || 0))
        setBaskets((current) =>
          current.map((item) =>
            item.id === basket.id
              ? {
                  ...item,
                  quantityOutstanding: Math.max(
                    0,
                    Number(item.quantityOutstanding || 0) - returnedQuantity,
                  ),
                  lastMovement: getTodayDateKey(),
                }
              : item,
          ),
        )
        if (returnedQuantity > 0) {
          addBasketMovement({
            id: `BM-${String(basketMovements.length + 1).padStart(3, '0')}`,
            basketId: basket.id,
            customer: basket.customer,
            type: 'cancel-order',
            quantity: returnedQuantity,
            date: getTodayDateKey(),
          })
        }
      }
      setCustomers((current) =>
        current.map((customer) =>
          customer.id === order.customerId
            ? {
                ...customer,
                lifetimeOrders: Math.max(
                  0,
                  Number(customer.lifetimeOrders || 0) -
                    (Number(order.totalAmount || 0) > 0 ? 1 : 0),
                ),
                lifetimeSales: Math.max(
                  0,
                  Number(customer.lifetimeSales || 0) - Number(order.totalAmount || 0),
                ),
                outstandingBaskets: Math.max(
                  0,
                  Number(customer.outstandingBaskets || 0) - returnedQuantity,
                ),
              }
            : customer,
        ),
      )
      cancelOrderRecord(order.id, {
        paymentStatus: 'cancelled',
        remainingDue: 0,
        refundDue: order.paymentStatus === 'paid'
          ? Number(order.totalAmount || 0)
          : Number(order.deposit || 0),
        cancelledAt: getTodayDateKey(),
      })
    } catch (cancelError) {
      setError(
        cancelError instanceof Error
          ? cancelError.message
          : 'ยกเลิกพรีออเดอร์และคืนสต็อกไม่สำเร็จ',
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
                <div className="erp-actions">
                  {!order.allocated && (
                    <button
                      className="primary-button"
                      type="button"
                      onClick={() => allocateOrder(order)}
                    >
                      ตัดสต็อกเข้าคิวแพ็ค
                    </button>
                  )}
                  {role === 'admin' && (
                    <button
                      className="text-button delete-button"
                      type="button"
                      onClick={() => cancelPreOrder(order)}
                    >
                      ยกเลิกพรีออเดอร์
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </section>
      )}
    </div>
  )
}

export default PreOrdersView
