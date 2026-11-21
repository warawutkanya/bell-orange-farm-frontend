import { useEffect, useRef, useState } from 'react'
import playBell from './playBell.js'
import './monitor.css'

const columns = [
  { status: 'packing', title: 'กำลังจัด' },
  { status: 'ready', title: 'จัดเสร็จ' },
  { status: 'sent', title: 'ส่งแล้ว' },
]

const initialOrders = [
  {
    id: 'ตัวอย่าง-001',
    customer: 'ลูกค้าตัวอย่าง The Mall',
    channel: 'The Mall',
    boxes: 2,
    orangeKg: 6,
    status: 'packing',
  },
  {
    id: 'ตัวอย่าง-002',
    customer: 'ลูกค้าตัวอย่าง TikTok',
    channel: 'TikTok',
    boxes: 1,
    orangeKg: 3,
    status: 'packing',
  },
  {
    id: 'ตัวอย่าง-003',
    customer: 'ลูกค้าตัวอย่างร้านราดหน้า',
    channel: 'ราดหน้า',
    boxes: 3,
    orangeKg: 9,
    status: 'ready',
  },
  {
    id: 'ตัวอย่าง-004',
    customer: 'ลูกค้าตัวอย่างขายส่ง',
    channel: 'ขายส่ง (กก.)',
    boxes: 0,
    orangeKg: 20,
    status: 'sent',
  },
]

function getNextStatus(status) {
  if (status === 'packing') {
    return 'ready'
  }
  if (status === 'ready') {
    return 'sent'
  }
  return 'packing'
}

function getActionLabel(status) {
  if (status === 'packing') {
    return 'จัดเสร็จ'
  }
  if (status === 'ready') {
    return 'ส่งแล้ว'
  }
  return 'จัดใหม่'
}

function TvMonitorView() {
  const monitorRef = useRef(null)
  const [orders, setOrders] = useState(initialOrders)
  const [soundEnabled, setSoundEnabled] = useState(true)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [monitorError, setMonitorError] = useState('')

  useEffect(() => {
    function updateFullscreenState() {
      setIsFullscreen(Boolean(document.fullscreenElement))
    }

    document.addEventListener('fullscreenchange', updateFullscreenState)
    return () => document.removeEventListener('fullscreenchange', updateFullscreenState)
  }, [])

  function moveOrder(orderId, status) {
    setOrders((currentOrders) =>
      currentOrders.map((order) => (order.id === orderId ? { ...order, status } : order)),
    )
    if (soundEnabled) {
      testBell()
    }
  }

  function testBell() {
    setMonitorError('')
    try {
      playBell()
    } catch (error) {
      setMonitorError(
        error instanceof Error ? error.message : 'เล่นเสียงแจ้งเตือนไม่สำเร็จ',
      )
    }
  }

  async function toggleFullscreen() {
    setMonitorError('')
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen()
      } else {
        await monitorRef.current?.requestFullscreen()
      }
    } catch {
      setMonitorError('เปิดโหมดเต็มจอไม่สำเร็จ')
    }
  }

  return (
    <div className="monitor-page" ref={monitorRef}>
      <div className="monitor-heading">
        <div>
          <p className="eyebrow">มอนิเตอร์โรงแพ็ค</p>
          <h2>สถานะการจัดออเดอร์</h2>
        </div>
        <div className="monitor-actions">
          <span className="sample-data-badge">ข้อมูลตัวอย่าง</span>
          <button
            className="secondary-button"
            type="button"
            onClick={() => setSoundEnabled((enabled) => !enabled)}
          >
            {soundEnabled ? 'ปิดเสียงเตือน' : 'เปิดเสียงเตือน'}
          </button>
          <button className="secondary-button" type="button" onClick={testBell}>
            ทดลองเสียง
          </button>
          <button className="primary-button" type="button" onClick={toggleFullscreen}>
            {isFullscreen ? 'ออกจากเต็มจอ' : 'เต็มจอ'}
          </button>
        </div>
      </div>

      <p className="monitor-demo-note">
        รายการด้านล่างเป็นข้อมูลตัวอย่าง การเปลี่ยนสถานะยังไม่บันทึกลงระบบออเดอร์
      </p>
      {monitorError && (
        <p className="form-error" role="alert">
          {monitorError}
        </p>
      )}

      <div className="tv-monitor-columns">
        {columns.map((column) => {
          const columnOrders = orders.filter((order) => order.status === column.status)
          return (
            <section
              className="tv-monitor-column"
              key={column.status}
              aria-label={column.title}
            >
              <div className="monitor-column-heading">
                <h3>{column.title}</h3>
                <span className="count-badge">{columnOrders.length}</span>
              </div>

              {columnOrders.length === 0 ? (
                <p className="empty-state">ไม่มีรายการ</p>
              ) : (
                <ul className="monitor-order-list">
                  {columnOrders.map((order) => {
                    const nextStatus = getNextStatus(column.status)
                    return (
                      <li className="monitor-order-card" key={order.id}>
                        <div className="monitor-order-topline">
                          <strong>{order.id}</strong>
                          <span className={`status-pill status-${order.status}`}>
                            {column.title}
                          </span>
                        </div>
                        <p>{order.customer}</p>
                        <dl>
                          <div>
                            <dt>ช่องทาง</dt>
                            <dd>{order.channel}</dd>
                          </div>
                          <div>
                            <dt>ส้ม</dt>
                            <dd>{order.orangeKg} กก.</dd>
                          </div>
                          <div>
                            <dt>กล่อง</dt>
                            <dd>{order.boxes} ใบ</dd>
                          </div>
                        </dl>
                        <button
                          className="primary-button monitor-status-button"
                          type="button"
                          onClick={() => moveOrder(order.id, nextStatus)}
                        >
                          {getActionLabel(column.status)}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>
          )
        })}
      </div>
    </div>
  )
}

export default TvMonitorView
