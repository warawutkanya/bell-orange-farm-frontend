import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import QRCode from 'qrcode'
import { getTodayDateKey } from '../../context/orangeFarmState.js'
import { useOrangeFarm } from '../../context/useOrangeFarm.js'
import {
  adminAndStaffRoles,
  adminRoles,
  allRoles,
  requireRole,
} from '../../navigation/rolePermissions.js'
import OrderTable from './OrderTable.jsx'
import EditOrderDialog from './EditOrderDialog.jsx'
import { formatCurrency, restoreReservedOrderStock } from './orderUtils.js'
import './orders.css'

function PrintOrderDialog({ order, type, onClose }) {
  const [qrDataUrl, setQrDataUrl] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    const payload = JSON.stringify({
      bill: order.id,
      customer: order.customer,
      amount: order.totalAmount,
      date: order.date,
    })
    QRCode.toDataURL(payload, { width: 180, margin: 1 })
      .then((dataUrl) => {
        if (active) {
          setQrDataUrl(dataUrl)
        }
      })
      .catch((qrError) => {
        if (active) {
          setError(qrError instanceof Error ? qrError.message : 'สร้าง QR Code ไม่สำเร็จ')
        }
      })

    return () => {
      active = false
    }
  }, [order])

  function printSlip() {
    try {
      window.print()
    } catch (printError) {
      setError(printError instanceof Error ? printError.message : 'สั่งพิมพ์เอกสารไม่สำเร็จ')
    }
  }

  return (
    <div className="print-dialog-backdrop">
      <section
        className="print-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="print-dialog-title"
      >
        <div className="print-dialog-actions">
          <button className="secondary-button" type="button" onClick={onClose}>ปิด</button>
          <button className="primary-button" type="button" onClick={printSlip}>พิมพ์</button>
        </div>
        <article className="order-print-sheet">
          <h2 id="print-dialog-title">
            {type === 'qr' ? 'สลิป QR อ้างอิงบิล' : 'ใบส่งสินค้า'}
          </h2>
          <p>ไร่ส้มปิยพร</p>
          <dl>
            <div><dt>เลขบิล</dt><dd>{order.id}</dd></div>
            <div><dt>วันที่</dt><dd>{order.date}</dd></div>
            <div><dt>วันนัดจัดส่ง</dt><dd>{order.deliveryDate || '—'}</dd></div>
            <div><dt>ลูกค้า</dt><dd>{order.customer}</dd></div>
            <div><dt>เบอร์โทร</dt><dd>{order.customerPhone || '—'}</dd></div>
            <div><dt>ที่อยู่</dt><dd>{order.customerAddress || '—'}</dd></div>
          </dl>
          {(order.notes || order.note) && <p>หมายเหตุ: {order.notes || order.note}</p>}
          <h3>รายการสินค้า</h3>
          <ul>
            {(order.items || []).map((item) => (
              <li key={`${item.id}-${item.quantity}`}>
                <span>{item.name} × {item.quantity} {item.unit}</span>
                <span>{formatCurrency(item.quantity * item.unitPrice)} บาท</span>
              </li>
            ))}
            {!order.items?.length && (
              <li><span>{order.orangeKg || 0} กก. · {order.boxes || 0} กล่อง</span></li>
            )}
          </ul>
          <p className="print-total">
            ยอดสุทธิ {order.totalAmount == null ? '—' : `${formatCurrency(order.totalAmount)} บาท`}
          </p>
          {type === 'qr' && (
            <div className="print-qr">
              {qrDataUrl ? <img src={qrDataUrl} alt={`QR อ้างอิงบิล ${order.id}`} /> : <p>กำลังสร้าง QR Code...</p>}
              <small>QR นี้ใช้อ้างอิงรายละเอียดบิล ไม่ใช่ QR รับชำระเงิน</small>
            </div>
          )}
        </article>
        {error && <p className="form-error" role="alert">{error}</p>}
      </section>
    </div>
  )
}

function DailyOrdersView({ role }) {
  const {
    orders,
    updateOrder,
    updateOrderStatus,
    cancelOrder: cancelOrderRecord,
    stockLots,
    orangeKgStock,
    boxStock,
    setStockLots,
    setOrangeKgStock,
    setBoxStock,
    baskets,
    setBaskets,
    setCustomers,
    basketMovements,
    addBasketMovement,
    products,
    masterData,
  } = useOrangeFarm()
  const [printSelection, setPrintSelection] = useState(null)
  const [editingOrder, setEditingOrder] = useState(null)
  const [error, setError] = useState('')
  const navigate = useNavigate()
  const dailyOrders = orders.filter((order) => order.date === getTodayDateKey())

  function advanceStatus(order, nextStatus) {
    if (nextStatus) {
      updateOrderStatus(order.id, nextStatus)
      setError('')
    }
  }

  function cancelOrder(order) {
    setError('')
    if (!requireRole(role, adminRoles, setError)) {
      return
    }
    if (
      order.status === 'sent' ||
      order.status === 'cancelled' ||
      order.transferOrder
    ) {
      setError('ยกเลิกบิลนี้ไม่ได้ เนื่องจากส่งแล้วหรือเป็นรายการโยกส้ม')
      return
    }
    if (!window.confirm(`ยืนยันยกเลิกบิล ${order.id} และคืนสต็อกหรือไม่?`)) {
      return
    }

    try {
      const isUnallocatedPreOrder = order.preOrder && !order.allocated
      if (!isUnallocatedPreOrder) {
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
        returnedQuantity = Math.min(
          basketQuantity,
          Number(basket.quantityOutstanding || 0),
        )
        setBaskets((current) =>
          current.map((item) =>
            item.id === basket.id
              ? {
                  ...item,
                  quantityOutstanding:
                    Math.max(0, Number(item.quantityOutstanding || 0) - returnedQuantity),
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

      const refundDue =
        order.paymentStatus === 'paid'
          ? Number(order.totalAmount || 0)
          : Number(order.deposit || 0)
      cancelOrderRecord(order.id, {
        paymentStatus: 'cancelled',
        remainingDue: 0,
        refundDue,
        cancelledAt: getTodayDateKey(),
      })
      setError('')
    } catch (cancelError) {
      setError(
        cancelError instanceof Error
          ? cancelError.message
          : 'ยกเลิกบิลและคืนสต็อกไม่สำเร็จ',
      )
    }
  }

  function receivePayment(order) {
    if (!requireRole(role, adminRoles, setError)) {
      return
    }
    if (!['credit', 'deposit'].includes(order.paymentStatus) || Number(order.remainingDue) <= 0) {
      setError('บิลนี้ไม่มียอดลูกหนี้คงค้างให้รับชำระ')
      return
    }
    try {
      updateOrder(order.id, {
        paymentStatus: 'paid',
        remainingDue: 0,
        paidAt: getTodayDateKey(),
      })
      setError('')
    } catch (paymentError) {
      setError(paymentError instanceof Error ? paymentError.message : 'รับชำระ AR ไม่สำเร็จ')
    }
  }

  function saveEditedOrder(orderId, changes) {
    if (!requireRole(role, allRoles, setError)) {
      return
    }
    updateOrder(orderId, changes)
  }

  function openTransfer(order) {
    if (!requireRole(role, adminAndStaffRoles, setError)) {
      return
    }
    navigate(`/orders/transfer?source=${encodeURIComponent(order.id)}`)
  }

  return (
    <div className="orders-page">
      <div className="orders-page-heading">
        <div>
          <p className="eyebrow">ออเดอร์และเคลม</p>
          <h2>ออเดอร์ประจำวัน</h2>
        </div>
        <span className="count-badge">{dailyOrders.length} บิล</span>
      </div>
      <section className="records-section">
        <div className="section-heading">
          <div>
            <h2>รายการบิลวันนี้</h2>
            <p>เปลี่ยนสถานะตามขั้นตอน กำลังจัด → จัดเสร็จ → ส่งแล้ว</p>
          </div>
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <OrderTable
          orders={dailyOrders}
          onAdvanceStatus={advanceStatus}
          onCancel={role === 'admin' ? cancelOrder : undefined}
          onReceivePayment={role === 'admin' ? receivePayment : undefined}
          onTransfer={role === 'admin' || role === 'staff' ? openTransfer : undefined}
          onEdit={role === 'admin' || role === 'order_taker' || role === 'staff'
            ? (order) => {
                if (!requireRole(role, allRoles, setError)) {
                  return
                }
                setEditingOrder(order)
              }
            : undefined}
          onPrint={(order, type) => setPrintSelection({ order, type })}
        />
      </section>
      {printSelection && (
        <PrintOrderDialog
          order={printSelection.order}
          type={printSelection.type}
          onClose={() => setPrintSelection(null)}
        />
      )}
      {editingOrder && (
        <EditOrderDialog
          order={editingOrder}
          role={role}
          products={products}
          masterData={masterData}
          stockLots={stockLots}
          orangeKgStock={orangeKgStock}
          boxStock={boxStock}
          setStockLots={setStockLots}
          setOrangeKgStock={setOrangeKgStock}
          setBoxStock={setBoxStock}
          onSave={(changes) => saveEditedOrder(editingOrder.id, changes)}
          onClose={() => setEditingOrder(null)}
        />
      )}
    </div>
  )
}

export default DailyOrdersView
