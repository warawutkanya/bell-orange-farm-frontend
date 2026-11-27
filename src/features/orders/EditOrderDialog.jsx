import { useState } from 'react'
import { allRoles, requireRole } from '../../navigation/rolePermissions.js'
import {
  calculateBoxCost,
  calculateOrderTotals,
  formatCurrency,
  replaceReservedOrderStock,
} from './orderUtils.js'

function EditOrderDialog({
  order,
  role,
  products,
  masterData,
  stockLots,
  orangeKgStock,
  boxStock,
  setStockLots,
  setOrangeKgStock,
  setBoxStock,
  onSave,
  onClose,
}) {
  const [draft, setDraft] = useState({
    customer: order.customer || '',
    customerPhone: order.customerPhone || '',
    customerAddress: order.customerAddress || '',
    deliveryDate: order.deliveryDate || '',
    notes: order.notes || order.note || '',
  })
  const [items, setItems] = useState((order.items || []).map((item) => ({ ...item })))
  const [newProductId, setNewProductId] = useState(products[0]?.id || '')
  const [error, setError] = useState('')
  const arPaymentSettled =
    order.paymentMethod === 'credit' && order.paymentStatus === 'paid'
  const totals = calculateOrderTotals(items, order.discount, order.deliveryFee)

  function updateDraft(field, value) {
    setDraft((current) => ({ ...current, [field]: value }))
  }

  function updateItem(index, field, value) {
    setItems((current) =>
      current.map((item, itemIndex) =>
        itemIndex === index
          ? {
              ...item,
              [field]: field === 'quantity' ? Number(value) : value,
            }
          : item,
      ),
    )
  }

  function changeItemProduct(index, productId) {
    const product = products.find((item) => item.id === productId)
    if (!product) {
      return
    }
    setItems((current) =>
      current.map((item, itemIndex) =>
        itemIndex === index
          ? {
              ...product,
              quantity: item.quantity,
              unitPrice: Number(
                product.prices?.[order.channel] ?? product.unitPrice ?? 0,
              ),
            }
          : item,
      ),
    )
  }

  function addItem() {
    const product = products.find((item) => item.id === newProductId)
    if (!product) {
      setError('ไม่พบสินค้าที่เลือก')
      return
    }
    setError('')
    setItems((current) => [
      ...current,
      {
        ...product,
        quantity: 1,
        unitPrice: Number(product.prices?.[order.channel] ?? product.unitPrice ?? 0),
      },
    ])
  }

  function saveChanges(event) {
    event.preventDefault()
    setError('')
    if (!requireRole(role, allRoles, setError)) {
      return
    }
    if (!draft.customer.trim() || !draft.customerAddress.trim() || !draft.deliveryDate) {
      setError('กรุณากรอกชื่อลูกค้า ที่อยู่ และวันส่งให้ครบ')
      return
    }
    if (
      items.length === 0 ||
      items.some(
        (item) =>
          !Number.isFinite(Number(item.quantity)) ||
          Number(item.quantity) <= 0 ||
          (item.unit === 'กล่อง' && !Number.isInteger(Number(item.quantity))) ||
          !Number.isFinite(Number(item.unitPrice)) ||
          Number(item.unitPrice) < 0,
      )
    ) {
      setError('กรุณาระบุรายการสินค้าและจำนวนที่ถูกต้อง')
      return
    }

    const itemsChanged = JSON.stringify(items) !== JSON.stringify(order.items || [])
    if (arPaymentSettled && itemsChanged) {
      setError('บิลลูกหนี้ที่รับชำระแล้วห้ามแก้รายการหรือยอดเงิน')
      return
    }
    if (itemsChanged && order.paymentStatus === 'deposit' && Number(order.deposit || 0) > totals.total) {
      setError('ยอดใหม่ต้องไม่น้อยกว่าเงินมัดจำที่รับไว้')
      return
    }

    let updatedStock = null
    if (itemsChanged && !(order.preOrder && !order.allocated)) {
      try {
        updatedStock = replaceReservedOrderStock(
          order,
          items,
          stockLots,
          orangeKgStock,
          boxStock,
        )
      } catch (stockError) {
        setError(
          stockError instanceof Error
            ? stockError.message
            : 'คืนสต็อกเดิมและตัดสต็อกใหม่ไม่สำเร็จ',
        )
        return
      }
    }

    const nextOrder = {
      customer: draft.customer.trim(),
      customerPhone: draft.customerPhone.trim(),
      customerAddress: draft.customerAddress.trim(),
      deliveryDate: draft.deliveryDate,
      notes: draft.notes.trim(),
    }
    if (itemsChanged) {
      const allocatedOrder = !(order.preOrder && !order.allocated)
      nextOrder.items = items
      nextOrder.boxes = items
        .filter((item) => item.boxStockKey)
        .reduce((sum, item) => sum + Number(item.quantity), 0)
      nextOrder.orangeKg = items.reduce(
        (sum, item) => sum + Number(item.quantity) * Number(item.kgPerUnit || 0),
        0,
      )
      nextOrder.subtotal = totals.subtotal
      nextOrder.totalAmount = totals.total
      nextOrder.boxCostOfGoods = calculateBoxCost(items, masterData.boxCosts)
      nextOrder.costOfGoods = allocatedOrder ? updatedStock.costOfGoods : null
      nextOrder.stockReservation = allocatedOrder
        ? updatedStock.stockReservation
        : null
      if (order.paymentStatus === 'credit') {
        nextOrder.remainingDue = totals.total
      } else if (order.paymentStatus === 'deposit') {
        nextOrder.remainingDue = Math.max(0, totals.total - Number(order.deposit || 0))
      }
    }

    try {
      onSave(nextOrder)
      if (updatedStock) {
        setStockLots(updatedStock.stockLots)
        setOrangeKgStock(updatedStock.orangeKgStock)
        setBoxStock(updatedStock.boxStock)
      }
      onClose()
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'บันทึกการแก้ไขบิลไม่สำเร็จ')
    }
  }

  return (
    <div className="edit-order-dialog-backdrop">
      <section
        className="edit-order-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-order-title"
      >
        <form className="orders-form" onSubmit={saveChanges}>
          <div className="print-dialog-actions">
            <button className="secondary-button" type="button" onClick={onClose}>ปิด</button>
            <button className="primary-button" type="submit">บันทึกการแก้ไข</button>
          </div>
          <div>
            <p className="eyebrow">ออเดอร์ประจำวัน</p>
            <h2 id="edit-order-title">แก้ไขบิล {order.id}</h2>
          </div>
          {arPaymentSettled && (
            <p className="erp-note">
              บิลลูกหนี้นี้รับชำระแล้ว ระบบล็อกยอดเงินและรายการสินค้า แต่ยังแก้ข้อมูลจัดส่งได้
            </p>
          )}
          <div className="orders-form-grid">
            <label className="orders-field" htmlFor="edit-customer-name">
              ชื่อลูกค้า
              <input
                id="edit-customer-name"
                className="orders-input"
                value={draft.customer}
                onChange={(event) => updateDraft('customer', event.target.value)}
                required
              />
            </label>
            <label className="orders-field" htmlFor="edit-customer-phone">
              เบอร์โทร
              <input
                id="edit-customer-phone"
                className="orders-input"
                value={draft.customerPhone}
                onChange={(event) => updateDraft('customerPhone', event.target.value)}
              />
            </label>
            <label className="orders-field orders-field-wide" htmlFor="edit-customer-address">
              ที่อยู่จัดส่ง
              <input
                id="edit-customer-address"
                className="orders-input"
                value={draft.customerAddress}
                onChange={(event) => updateDraft('customerAddress', event.target.value)}
                required
              />
            </label>
            <label className="orders-field" htmlFor="edit-delivery-date">
              วันส่ง
              <input
                id="edit-delivery-date"
                className="orders-input"
                type="date"
                value={draft.deliveryDate}
                onChange={(event) => updateDraft('deliveryDate', event.target.value)}
                required
              />
            </label>
            <label className="orders-field orders-field-wide" htmlFor="edit-order-notes">
              หมายเหตุ
              <textarea
                id="edit-order-notes"
                className="orders-input orders-textarea"
                rows="2"
                value={draft.notes}
                onChange={(event) => updateDraft('notes', event.target.value)}
              />
            </label>
          </div>
          <section className="edit-order-items">
            <div className="section-heading">
              <div>
                <h3>รายการสินค้า</h3>
                {!arPaymentSettled && (
                  <p>เมื่อบันทึก ระบบคืนสต็อกเดิมและตัดสต็อกตามรายการใหม่</p>
                )}
              </div>
            </div>
            {items.length === 0 ? (
              <p className="empty-state">ไม่มีรายการสินค้าในบิล</p>
            ) : (
              <div className="orders-table-wrap">
                <table className="orders-table">
                  <thead><tr><th>สินค้า</th><th>จำนวน</th><th>ราคา/หน่วย</th>{!arPaymentSettled && <th>จัดการ</th>}</tr></thead>
                  <tbody>
                    {items.map((item, index) => (
                      <tr key={`${item.id}-${index}`}>
                        <td>
                          {arPaymentSettled ? item.name : (
                            <select
                              className="orders-input"
                              aria-label={`สินค้าแถว ${index + 1}`}
                              value={item.id}
                              onChange={(event) => changeItemProduct(index, event.target.value)}
                            >
                              {!products.some((product) => product.id === item.id) && (
                                <option value={item.id}>{item.name} (ไม่อยู่ในแคตตาล็อกแล้ว)</option>
                              )}
                              {products.map((product) => (
                                <option key={product.id} value={product.id}>{product.name}</option>
                              ))}
                            </select>
                          )}
                        </td>
                        <td>
                          {arPaymentSettled ? `${item.quantity} ${item.unit}` : (
                            <input
                              className="orders-input"
                              aria-label={`จำนวนสินค้าแถว ${index + 1}`}
                              type="number"
                              min="0.1"
                              step={item.unit === 'กล่อง' ? '1' : '0.1'}
                              value={item.quantity}
                              onChange={(event) => updateItem(index, 'quantity', event.target.value)}
                            />
                          )}
                        </td>
                        <td>{formatCurrency(item.unitPrice)} บาท</td>
                        {!arPaymentSettled && (
                          <td>
                            <button
                              className="text-button delete-button"
                              type="button"
                              onClick={() => setItems((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                            >
                              ลบรายการ
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {!arPaymentSettled && (
              <div className="erp-inline">
                <select
                  className="orders-input"
                  aria-label="เลือกสินค้าเพิ่ม"
                  value={newProductId}
                  onChange={(event) => setNewProductId(event.target.value)}
                >
                  {products.map((product) => (
                    <option key={product.id} value={product.id}>{product.name}</option>
                  ))}
                </select>
                <button
                  className="secondary-button"
                  type="button"
                  disabled={products.length === 0}
                  onClick={addItem}
                >
                  เพิ่มรายการสินค้า
                </button>
              </div>
            )}
          </section>
          {!arPaymentSettled && (
            <p className="order-total-line">ยอดใหม่ {formatCurrency(totals.total)} บาท</p>
          )}
          {error && <p className="form-error" role="alert">{error}</p>}
        </form>
      </section>
    </div>
  )
}

export default EditOrderDialog
