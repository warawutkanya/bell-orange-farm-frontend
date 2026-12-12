import { useEffect, useMemo, useRef, useState } from 'react'
import { addDaysToDateKey, getTodayDateKey } from '../../context/orangeFarmState.js'
import { useOrangeFarm } from '../../context/useOrangeFarm.js'
import {
  calculateBoxCost,
  calculateOrderTotals,
  formatCurrency,
  reserveOrderStock,
} from './orderUtils.js'
import './orders.css'

function createNextRecordId(prefix, records) {
  let sequence = records.length + 1
  let id = `${prefix}-${String(sequence).padStart(3, '0')}`
  while (records.some((record) => record.id === id)) {
    sequence += 1
    id = `${prefix}-${String(sequence).padStart(3, '0')}`
  }
  return id
}

function PosIntakeView() {
  const {
    customers,
    orders,
    products,
    salesChannels,
    addOrder,
    addBasketMovement,
    baskets,
    basketMovements,
    masterData,
    setBaskets,
    setCustomers,
    setStockLots,
    setOrangeKgStock,
    setBoxStock,
    stockLots,
    orangeKgStock,
    boxStock,
  } = useOrangeFarm()
  const customerSearchRef = useRef(null)
  const [customerSearch, setCustomerSearch] = useState('')
  const [showCustomerMatches, setShowCustomerMatches] = useState(false)
  const [selectedCustomerId, setSelectedCustomerId] = useState('')
  const [showNewCustomer, setShowNewCustomer] = useState(false)
  const [newCustomer, setNewCustomer] = useState({ name: '', phone: '', address: '' })
  const [quantities, setQuantities] = useState({})
  const [channel, setChannel] = useState('')
  const [discount, setDiscount] = useState(0)
  const [deliveryFee, setDeliveryFee] = useState(0)
  const [deliveryDate, setDeliveryDate] = useState(getTodayDateKey())
  const [basketCount, setBasketCount] = useState('0')
  const [paymentMethod, setPaymentMethod] = useState('cash')
  const [isPreOrder, setIsPreOrder] = useState(false)
  const [deposit, setDeposit] = useState(0)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    function closeCustomerMatches(event) {
      if (!customerSearchRef.current?.contains(event.target)) {
        setShowCustomerMatches(false)
      }
    }

    document.addEventListener('pointerdown', closeCustomerMatches)
    return () => document.removeEventListener('pointerdown', closeCustomerMatches)
  }, [])

  const selectedCustomer = customers.find((customer) => customer.id === selectedCustomerId)
  const activeChannel = salesChannels.includes(channel) ? channel : salesChannels[0] || ''
  const matches = useMemo(() => {
    const query = customerSearch.trim().toLocaleLowerCase('th-TH')
    if (!query || selectedCustomerId) {
      return []
    }
    return customers.filter(
      (customer) =>
        customer.name.toLocaleLowerCase('th-TH').includes(query) ||
        customer.phone.includes(query),
    )
  }, [customerSearch, customers, selectedCustomerId])

  const cartItems = products
    .filter((product) => Number(quantities[product.id]) > 0)
    .map((product) => ({
      ...product,
      quantity: Number(quantities[product.id]),
      unitPrice: Number(product.prices?.[activeChannel] ?? product.unitPrice ?? 0),
    }))
  const totals = calculateOrderTotals(cartItems, discount, deliveryFee)
  const boxCount = cartItems
    .filter((item) => item.boxStockKey)
    .reduce((total, item) => total + item.quantity, 0)
  const orangeKg = cartItems.reduce(
    (total, item) => total + item.quantity * item.kgPerUnit,
    0,
  )

  function changeQuantity(productId, nextQuantity) {
    setQuantities((current) => ({ ...current, [productId]: Math.max(0, nextQuantity) }))
  }

  function chooseCustomer(customer) {
    setSelectedCustomerId(customer.id)
    setCustomerSearch(customer.name)
    setShowCustomerMatches(false)
    setShowNewCustomer(false)
  }

  function createCustomer() {
    const name = newCustomer.name.trim()
    const phone = newCustomer.phone.trim()
    const address = newCustomer.address.trim()
    if (!name || !phone || !address) {
      setError('กรุณากรอกชื่อลูกค้า เบอร์โทร และที่อยู่ให้ครบ')
      return
    }
    if (customers.some((customer) => customer.phone.trim() === phone)) {
      setError('มีลูกค้าที่ใช้เบอร์โทรนี้แล้ว')
      return
    }

    const customer = {
      id: createNextRecordId('CUS', customers),
      name,
      phone,
      address,
      outstandingBaskets: 0,
      lifetimeOrders: 0,
      lifetimeSales: 0,
      priceHistory: [],
    }
    setCustomers((current) => [...current, customer])
    setSelectedCustomerId(customer.id)
    setCustomerSearch(customer.name)
    setNewCustomer({ name: '', phone: '', address: '' })
    setShowNewCustomer(false)
    setError('')
  }

  function submitOrder(event) {
    event.preventDefault()
    setError('')
    setSuccess('')
    if (!selectedCustomer) {
      setError('กรุณาค้นหาและเลือกลูกค้าก่อนบันทึก')
      return
    }
    if (cartItems.length === 0) {
      setError('กรุณาเลือกสินค้าอย่างน้อย 1 รายการ')
      return
    }
    if (isPreOrder && Number(deposit) > totals.total) {
      setError('เงินมัดจำต้องไม่เกินยอดสุทธิ')
      return
    }
    const basketsToSend = Number(basketCount)
    if (!Number.isInteger(basketsToSend) || basketsToSend < 0) {
      setError('จำนวนตะกร้าที่ติดไปต้องเป็นจำนวนเต็มตั้งแต่ 0 ใบขึ้นไป')
      return
    }
    const existingBasket = baskets.find(
      (basket) => basket.customerId === selectedCustomer.id,
    )
    const basketId = existingBasket?.id || createNextRecordId('BASKET', baskets)

    try {
      let costOfGoods = null
      let stockReservation
      if (!isPreOrder) {
        const stock = reserveOrderStock(cartItems, stockLots, orangeKgStock, boxStock)
        costOfGoods = stock.costOfGoods
        stockReservation = stock.stockReservation
        setStockLots(stock.stockLots)
        setOrangeKgStock(stock.orangeKgStock)
        setBoxStock(stock.boxStock)
      }
      const boxCostOfGoods = calculateBoxCost(cartItems, masterData.boxCosts)

      const today = getTodayDateKey()
      let sequence = orders.filter((order) => order.date === today).length + 1
      let id = `ORD-${today.replace(/-/g, '')}-${String(sequence).padStart(3, '0')}`
      while (orders.some((order) => order.id === id)) {
        sequence += 1
        id = `ORD-${today.replace(/-/g, '')}-${String(sequence).padStart(3, '0')}`
      }
      addOrder({
        id,
        customerId: selectedCustomer.id,
        customer: selectedCustomer.name,
        customerPhone: selectedCustomer.phone,
        customerAddress: selectedCustomer.address,
        channel: activeChannel,
        deliveryDate,
        items: cartItems,
        boxes: boxCount,
        basketCount: basketsToSend,
        orangeKg,
        totalAmount: totals.total,
        costOfGoods,
        boxCostOfGoods,
        ...(stockReservation ? { stockReservation } : {}),
        subtotal: totals.subtotal,
        discount: totals.discount,
        deliveryFee: totals.deliveryFee,
        paymentMethod,
        paymentStatus: isPreOrder ? 'deposit' : paymentMethod === 'cash' ? 'paid' : 'credit',
        deposit: isPreOrder ? Number(deposit) || 0 : 0,
        remainingDue: isPreOrder
          ? Math.max(0, totals.total - (Number(deposit) || 0))
          : paymentMethod === 'credit'
            ? totals.total
            : 0,
        dueDate:
          paymentMethod === 'credit'
            ? addDaysToDateKey(today, 7)
            : today,
        preOrder: isPreOrder,
        allocated: !isPreOrder,
        status: isPreOrder ? 'preorder' : 'packing',
        date: today,
      })
      if (basketsToSend > 0) {
        setBaskets((current) => {
          const existingBasket = current.find((basket) => basket.customerId === selectedCustomer.id)
          if (existingBasket) {
            return current.map((basket) =>
              basket.id === existingBasket.id
                ? {
                    ...basket,
                    quantityOutstanding: Number(basket.quantityOutstanding || 0) + basketsToSend,
                    lastMovement: today,
                  }
                : basket,
            )
          }
          return [
            ...current,
            {
              id: basketId,
              customerId: selectedCustomer.id,
              customer: selectedCustomer.name,
              quantityOutstanding: basketsToSend,
              lastMovement: today,
            },
          ]
        })
        setCustomers((current) =>
          current.map((customer) =>
            customer.id === selectedCustomer.id
              ? {
                  ...customer,
                  outstandingBaskets:
                    Number(customer.outstandingBaskets || 0) + basketsToSend,
                }
              : customer,
          ),
        )
        addBasketMovement({
          id: createNextRecordId('BM', basketMovements),
          basketId,
          orderId: id,
          customer: selectedCustomer.name,
          type: 'sent-with-order',
          quantity: basketsToSend,
          date: today,
        })
      }

      setQuantities({})
      setDiscount(0)
      setDeliveryFee(0)
      setDeliveryDate(today)
      setBasketCount('0')
      setDeposit(0)
      setIsPreOrder(false)
      setSuccess(`บันทึกบิล ${id} แล้ว`)
    } catch (stockError) {
      setError(stockError instanceof Error ? stockError.message : 'บันทึกออเดอร์ไม่สำเร็จ')
    }
  }

  return (
    <div className="orders-page">
      <div className="orders-page-heading">
        <div>
          <p className="eyebrow">ออเดอร์และเคลม</p>
          <h2>รับออเดอร์</h2>
        </div>
        <span className="count-badge">ลูกค้าทั้งหมด {customers.length} ราย</span>
      </div>

      <form className="pos-form" onSubmit={submitOrder}>
        <section className="form-card">
          <div className="section-heading">
            <div>
              <h2>ข้อมูลลูกค้าและช่องทางขาย</h2>
              <p>ค้นหาลูกค้าประจำเพื่อกรอกข้อมูลจัดส่งอัตโนมัติ</p>
            </div>
          </div>
          <div className="orders-form-grid">
            <div className="orders-field orders-field-wide" ref={customerSearchRef}>
              <label htmlFor="customer-search">ค้นหาลูกค้า (ชื่อหรือเบอร์โทร)</label>
              <input
                id="customer-search"
                className="orders-input"
                type="search"
                value={customerSearch}
                aria-expanded={showCustomerMatches && matches.length > 0}
                aria-controls="customer-search-results"
                onFocus={() => setShowCustomerMatches(true)}
                onChange={(event) => {
                  setCustomerSearch(event.target.value)
                  setSelectedCustomerId('')
                  setShowCustomerMatches(true)
                }}
                autoComplete="off"
                placeholder="พิมพ์ชื่อลูกค้าหรือเบอร์โทร"
              />
              {showCustomerMatches && matches.length > 0 && (
                <div
                  id="customer-search-results"
                  className="customer-matches"
                  role="listbox"
                  aria-label="ผลการค้นหาลูกค้า"
                >
                  {matches.map((customer) => (
                    <button
                      key={customer.id}
                      type="button"
                      role="option"
                      aria-selected={false}
                      onClick={() => chooseCustomer(customer)}
                    >
                      <strong>{customer.name}</strong>
                      <span>{customer.phone} · {customer.address}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="orders-field">
              <label htmlFor="customer-phone">เบอร์โทร</label>
              <input
                id="customer-phone"
                className="orders-input"
                value={selectedCustomer?.phone || ''}
                readOnly
                placeholder="เลือกชื่อลูกค้า"
              />
            </div>
            <div className="orders-field">
              <label htmlFor="order-channel">ช่องทางขาย</label>
              <select
                id="order-channel"
                className="orders-input"
                value={activeChannel}
                onChange={(event) => setChannel(event.target.value)}
              >
                {salesChannels.map((item) => <option key={item}>{item}</option>)}
              </select>
            </div>
            <div className="orders-field orders-field-wide">
              <label htmlFor="customer-address">ที่อยู่จัดส่ง</label>
              <input
                id="customer-address"
                className="orders-input"
                value={selectedCustomer?.address || ''}
                readOnly
                placeholder="เลือกชื่อลูกค้า"
              />
            </div>
            <div className="orders-field orders-field-wide">
              <button
                className="secondary-button"
                type="button"
                onClick={() => {
                  setShowNewCustomer((show) => !show)
                  setSelectedCustomerId('')
                  setCustomerSearch('')
                }}
              >
                + ลูกค้าใหม่
              </button>
            </div>
            {showNewCustomer && (
              <>
                <div className="orders-field">
                  <label htmlFor="new-customer-name">ชื่อลูกค้าใหม่</label>
                  <input
                    id="new-customer-name"
                    className="orders-input"
                    value={newCustomer.name}
                    onChange={(event) =>
                      setNewCustomer((current) => ({ ...current, name: event.target.value }))
                    }
                  />
                </div>
                <div className="orders-field">
                  <label htmlFor="new-customer-phone">เบอร์โทรลูกค้าใหม่</label>
                  <input
                    id="new-customer-phone"
                    className="orders-input"
                    value={newCustomer.phone}
                    onChange={(event) =>
                      setNewCustomer((current) => ({ ...current, phone: event.target.value }))
                    }
                  />
                </div>
                <div className="orders-field orders-field-wide">
                  <label htmlFor="new-customer-address">ที่อยู่ลูกค้าใหม่</label>
                  <input
                    id="new-customer-address"
                    className="orders-input"
                    value={newCustomer.address}
                    onChange={(event) =>
                      setNewCustomer((current) => ({ ...current, address: event.target.value }))
                    }
                  />
                </div>
                <div className="orders-field orders-field-wide">
                  <button className="secondary-button" type="button" onClick={createCustomer}>
                    บันทึกลูกค้าใหม่
                  </button>
                </div>
              </>
            )}
          </div>
        </section>

        <div className="pos-columns">
          <section className="form-card">
            <div className="section-heading">
              <div>
                <h2>แคตตาล็อกสินค้า</h2>
                <p>เลือกสินค้าและปรับจำนวนที่ต้องการ</p>
              </div>
            </div>
            <div className="product-list">
              {products.map((product) => (
                <article className="product-row" key={product.id}>
                  <div>
                    <strong>{product.name}</strong>
                    <span>
                      {formatCurrency(product.prices?.[activeChannel] ?? product.unitPrice ?? 0)} บาท / {product.unit}
                    </span>
                  </div>
                  <div className="quantity-control">
                    <button
                      type="button"
                      aria-label={`ลด ${product.name}`}
                      onClick={() =>
                        changeQuantity(product.id, Number(quantities[product.id] || 0) - 1)
                      }
                    >
                      −
                    </button>
                    <output aria-label={`จำนวน ${product.name}`}>
                      {quantities[product.id] || 0}
                    </output>
                    <button
                      type="button"
                      aria-label={`เพิ่ม ${product.name}`}
                      onClick={() =>
                        changeQuantity(product.id, Number(quantities[product.id] || 0) + 1)
                      }
                    >
                      +
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>

          <section className="form-card order-summary-card">
            <div className="section-heading">
              <div>
                <h2>สรุปบิล</h2>
                <p>{orangeKg} กก. · {boxCount} กล่อง</p>
              </div>
            </div>
            <div className="order-summary-lines">
              {cartItems.length === 0 ? (
                <p className="empty-state">ยังไม่ได้เลือกสินค้า</p>
              ) : (
                cartItems.map((item) => (
                  <div className="order-summary-line" key={item.id}>
                    <span>{item.name} × {item.quantity} {item.unit}</span>
                    <strong>{formatCurrency(item.quantity * item.unitPrice)} บาท</strong>
                  </div>
                ))
              )}
            </div>
            <div className="orders-form-grid orders-money-fields">
              <div className="orders-field">
                <label htmlFor="order-delivery-date">วันนัดจัดส่ง</label>
                <input
                  id="order-delivery-date"
                  className="orders-input"
                  type="date"
                  value={deliveryDate}
                  onChange={(event) => setDeliveryDate(event.target.value)}
                  required
                />
              </div>
              <div className="orders-field">
                <label htmlFor="order-baskets">จำนวนตะกร้าที่ติดไป (ใบ)</label>
                <input
                  id="order-baskets"
                  className="orders-input"
                  type="number"
                  min="0"
                  step="1"
                  value={basketCount}
                  onChange={(event) => setBasketCount(event.target.value)}
                  required
                />
              </div>
              <div className="orders-field">
                <label htmlFor="order-discount">ส่วนลด (บาท)</label>
                <input
                  id="order-discount"
                  className="orders-input"
                  type="number"
                  min="0"
                  step="1"
                  value={discount}
                  onChange={(event) => setDiscount(event.target.value)}
                />
              </div>
              <div className="orders-field">
                <label htmlFor="order-delivery">ค่าส่ง (บาท)</label>
                <input
                  id="order-delivery"
                  className="orders-input"
                  type="number"
                  min="0"
                  step="1"
                  value={deliveryFee}
                  onChange={(event) => setDeliveryFee(event.target.value)}
                />
              </div>
            </div>
            <div className="order-total-line">
              <span>ยอดสุทธิ</span>
              <strong>{formatCurrency(totals.total)} บาท</strong>
            </div>

            <fieldset className="orders-fieldset">
              <legend>การชำระเงิน</legend>
              <label className="orders-choice">
                <input
                  type="radio"
                  name="payment-method"
                  value="cash"
                  checked={paymentMethod === 'cash'}
                  onChange={() => setPaymentMethod('cash')}
                />
                เงินสด
              </label>
              <label className="orders-choice">
                <input
                  type="radio"
                  name="payment-method"
                  value="credit"
                  checked={paymentMethod === 'credit'}
                  onChange={() => setPaymentMethod('credit')}
                />
                ลงบัญชีเครดิต (AR)
              </label>
            </fieldset>

            <label className="orders-choice preorder-choice">
              <input
                type="checkbox"
                checked={isPreOrder}
                onChange={(event) => setIsPreOrder(event.target.checked)}
              />
              บันทึกเป็นพรีออเดอร์ (ยังไม่ตัดสต็อก)
            </label>
            {isPreOrder && (
              <div className="orders-field">
                <label htmlFor="order-deposit">เงินมัดจำ (บาท)</label>
                <input
                  id="order-deposit"
                  className="orders-input"
                  type="number"
                  min="0"
                  max={totals.total}
                  step="1"
                  value={deposit}
                  onChange={(event) => setDeposit(event.target.value)}
                />
              </div>
            )}

            {error && <p className="form-error" role="alert">{error}</p>}
            {success && <p className="orders-success" role="status">{success}</p>}
            <button className="primary-button orders-submit" type="submit">
              บันทึกออเดอร์
            </button>
          </section>
        </div>
      </form>
    </div>
  )
}

export default PosIntakeView
