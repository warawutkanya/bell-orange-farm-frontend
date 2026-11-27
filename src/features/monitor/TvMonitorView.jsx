import { useEffect, useRef, useState } from 'react'
import { useOrangeFarm } from '../../context/useOrangeFarm.js'
import playBell from './playBell.js'
import './monitor.css'

const realtimeEventsEnabled = import.meta.env.VITE_REALTIME_EVENTS_ENABLED === 'true'

const columns = [
  { status: 'packing', title: 'กำลังจัด' },
  { status: 'ready', title: 'จัดเสร็จ' },
  { status: 'sent', title: 'ส่งแล้ว' },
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
  const { orders, updateOrderStatus, applyRemoteOrderEvent } = useOrangeFarm()
  const [soundEnabled, setSoundEnabled] = useState(true)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [monitorError, setMonitorError] = useState('')
  const [realtimeStatus, setRealtimeStatus] = useState(
    realtimeEventsEnabled ? 'connecting' : 'local-only',
  )

  useEffect(() => {
    function updateFullscreenState() {
      setIsFullscreen(Boolean(document.fullscreenElement))
    }

    document.addEventListener('fullscreenchange', updateFullscreenState)
    return () => document.removeEventListener('fullscreenchange', updateFullscreenState)
  }, [])

  useEffect(() => {
    if (!realtimeEventsEnabled) {
      return undefined
    }

    let active = true
    let retryTimer
    let retryDelay = 1000
    let socket

    function connect() {
      if (!active) {
        return
      }

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
      socket = new WebSocket(`${protocol}//${window.location.host}/api/events`)
      socket.onopen = () => {
        retryDelay = 1000
        setRealtimeStatus('connected')
      }
      socket.onmessage = (event) => {
        try {
          applyRemoteOrderEvent(JSON.parse(event.data))
        } catch (error) {
          console.error('[Orange Farm TV] Failed to process a realtime order update.', error)
        }
      }
      socket.onerror = () => socket.close()
      socket.onclose = () => {
        if (active) {
          setRealtimeStatus('offline')
          retryTimer = window.setTimeout(connect, retryDelay)
          retryDelay = Math.min(retryDelay * 2, 30000)
        }
      }
    }

    connect()
    return () => {
      active = false
      window.clearTimeout(retryTimer)
      socket?.close()
    }
  }, [applyRemoteOrderEvent])

  function moveOrder(orderId, status) {
    updateOrderStatus(orderId, status)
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
          <span className="sample-data-badge">
            {realtimeStatus === 'connected'
              ? 'เชื่อมต่อเรียลไทม์แล้ว'
              : realtimeStatus === 'connecting'
                ? 'กำลังเชื่อมต่อเรียลไทม์'
                : realtimeStatus === 'offline'
                  ? 'Offline · ใช้ข้อมูลในเครื่อง'
                  : 'Local-only · ใช้ข้อมูลในเครื่อง'}
          </span>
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
        รายการและสถานะเชื่อมกับข้อมูลออเดอร์กลาง ซึ่งใช้ร่วมกับหน้าสรุปยอดแพ็ค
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
                            <dd>
                              {order.orangeKg +
                                (order.transferredInKg || 0) -
                                (order.transferredOutKg || 0)} กก.
                            </dd>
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
