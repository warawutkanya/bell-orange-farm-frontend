import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { getTodayDateKey } from '../../context/orangeFarmState.js'
import { useOrangeFarm } from '../../context/useOrangeFarm.js'
import OrderTable from './OrderTable.jsx'
import { formatCurrency } from './orderUtils.js'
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
            <div><dt>ลูกค้า</dt><dd>{order.customer}</dd></div>
            <div><dt>เบอร์โทร</dt><dd>{order.customerPhone || '—'}</dd></div>
            <div><dt>ที่อยู่</dt><dd>{order.customerAddress || '—'}</dd></div>
          </dl>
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

function DailyOrdersView() {
  const { orders, updateOrderStatus } = useOrangeFarm()
  const [printSelection, setPrintSelection] = useState(null)
  const [error, setError] = useState('')
  const dailyOrders = orders.filter((order) => order.date === getTodayDateKey())

  function advanceStatus(order, nextStatus) {
    if (nextStatus) {
      updateOrderStatus(order.id, nextStatus)
      setError('')
    }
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
    </div>
  )
}

export default DailyOrdersView
