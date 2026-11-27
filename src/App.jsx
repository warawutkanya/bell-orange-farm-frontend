import { useEffect, useState } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import Header from './components/Header.jsx'
import Login from './components/Login.jsx'
import RoleGuard from './components/RoleGuard.jsx'
import Sidebar from './components/Sidebar.jsx'
import { OrangeFarmProvider } from './context/OrangeFarmContext.jsx'
import { useOrangeFarm } from './context/useOrangeFarm.js'
import PackingBoardView from './features/monitor/PackingBoardView.jsx'
import TvMonitorView from './features/monitor/TvMonitorView.jsx'
import ClaimsView from './features/orders/ClaimsView.jsx'
import DailyOrdersView from './features/orders/DailyOrdersView.jsx'
import OrderArchiveView from './features/orders/OrderArchiveView.jsx'
import PosIntakeView from './features/orders/PosIntakeView.jsx'
import PreOrdersView from './features/orders/PreOrdersView.jsx'
import TransferView from './features/orders/TransferView.jsx'
import ApArView from './features/finance/ApArView.jsx'
import SalesAnalyticsView from './features/finance/SalesAnalyticsView.jsx'
import ProductCatalogView from './features/products/ProductCatalogView.jsx'
import ProductBuilderView from './features/products/ProductBuilderView.jsx'
import PricingMatrixView from './features/products/PricingMatrixView.jsx'
import CustomersView from './features/system/CustomersView.jsx'
import SettingsView from './features/system/SettingsView.jsx'
import OutboundReturnView from './features/warehouse/OutboundReturnView.jsx'
import LotReceivingView from './features/warehouse/LotReceivingView.jsx'
import StockAuditView from './features/warehouse/StockAuditView.jsx'
import StockOverviewView from './features/warehouse/StockOverviewView.jsx'
import PlaceholderPage from './pages/PlaceholderPage.jsx'
import {
  appPages,
  homePathByRole,
  isValidRole,
} from './navigation/pages.js'
import { ApiTimeoutError, fetchWithTimeout } from './api/fetchWithTimeout.js'
import './App.css'

const implementedViews = {
  TvMonitorView,
  PackingBoardView,
  PosIntakeView,
  DailyOrdersView,
  PreOrdersView,
  TransferView,
  ClaimsView,
  OrderArchiveView,
  StockOverviewView,
  LotReceivingView,
  OutboundReturnView,
  StockAuditView,
  ProductCatalogView,
  ProductBuilderView,
  PricingMatrixView,
  ApArView,
  SalesAnalyticsView,
  CustomersView,
  SettingsView,
}

function AuthenticatedAppShell({ userRole, pageTitle, onLogout }) {
  const {
    apiStateLoaded,
    apiSyncStatus,
    apiSyncError,
    retryApiSync,
  } = useOrangeFarm()

  if (apiSyncStatus === 'loading') {
    return (
      <main className="login-page">
        <p className="empty-state" role="status">กำลังโหลดข้อมูลจากฐานข้อมูล...</p>
      </main>
    )
  }

  if (!apiStateLoaded) {
    return (
      <main className="login-page">
        <section className="login-card">
          <p className="login-error" role="alert">{apiSyncError}</p>
          <button type="button" className="login-button" onClick={retryApiSync}>
            เชื่อมต่อฐานข้อมูลอีกครั้ง
          </button>
        </section>
      </main>
    )
  }

  if (!['ready', 'saving', 'error'].includes(apiSyncStatus)) {
    return null
  }

  return (
    <div className="app-shell">
      <Sidebar role={userRole} />
      <div className="main-column">
        <Header title={pageTitle} onLogout={onLogout} />
        {apiSyncStatus === 'saving' && (
          <p className="sync-status" role="status">กำลังบันทึกข้อมูลลงฐานข้อมูล...</p>
        )}
        {apiSyncError && (
          <div className="sync-error" role="alert">
            <span>{apiSyncError}</span>
            <button type="button" className="secondary-button" onClick={retryApiSync}>
              ลองซิงค์อีกครั้ง
            </button>
          </div>
        )}
        <main className="page-content">
          <Routes>
            <Route path="/" element={<Navigate to={homePathByRole[userRole]} replace />} />
            <Route path="/admin" element={<Navigate to={homePathByRole[userRole]} replace />} />
            {appPages.map((page) => {
              const View = implementedViews[page.view]
              const pageElement = View
                ? <View role={userRole} />
                : <PlaceholderPage page={page} />

              return (
                <Route
                  key={page.path}
                  path={page.path}
                  element={
                    <RoleGuard role={userRole} page={page}>
                      {pageElement}
                    </RoleGuard>
                  }
                />
              )
            })}
            <Route
              path="*"
              element={<Navigate to={homePathByRole[userRole]} replace />}
            />
          </Routes>
        </main>
      </div>
    </div>
  )
}

function AppContent() {
  const [authStatus, setAuthStatus] = useState('checking')
  const [authError, setAuthError] = useState('')
  const [authAttempt, setAuthAttempt] = useState(0)
  const [userRole, setUserRole] = useState(null)
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const pageTitle = appPages.find((page) => page.path === pathname)?.title || 'ระบบจัดการสวนส้ม'

  useEffect(() => {
    const controller = new AbortController()
    let isCurrent = true

    fetchWithTimeout('/api/auth/session', {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (response) => {
        if (response.status === 401) {
          if (isCurrent) {
            setUserRole(null)
            setAuthError('')
            setAuthStatus('unauthenticated')
          }
          return
        }

        if (!response.ok) {
          throw new Error(`ระบบตรวจสอบการเข้าสู่ระบบตอบกลับสถานะ HTTP ${response.status}`)
        }

        const session = await response.json()
        if (!isValidRole(session.role)) {
          throw new Error('บัญชีนี้ไม่มีสิทธิ์การใช้งานที่ถูกต้อง')
        }

        if (isCurrent) {
          setUserRole(session.role)
          setAuthError('')
          setAuthStatus('authenticated')
        }
      })
      .catch((error) => {
        if (!isCurrent || error.name === 'AbortError') {
          return
        }
        console.error('[Orange Farm Auth] Failed to verify the session.', error)
        setUserRole(null)
        setAuthError(
          error instanceof ApiTimeoutError
            ? error.message
            : 'เชื่อมต่อ Backend ไม่ได้ กรุณาตรวจสอบสถานะระบบ',
        )
        setAuthStatus('error')
      })

    return () => {
      isCurrent = false
      controller.abort()
    }
  }, [authAttempt])

  function retryAuthCheck() {
    setAuthError('')
    setAuthStatus('checking')
    setAuthAttempt((attempt) => attempt + 1)
  }

  async function handleLogin(username, password) {
    try {
      const response = await fetchWithTimeout('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      })

      if (response.status === 401) {
        setAuthError('')
        setAuthStatus('unauthenticated')
        return false
      }

      if (!response.ok) {
        const contentType = response.headers.get('content-type') || ''
        let responseData = null
        if (contentType.toLowerCase().includes('application/json')) {
          responseData = await response.json()
        }
        throw new Error(
          responseData?.error || `ระบบเข้าสู่ระบบตอบกลับสถานะ HTTP ${response.status}`,
        )
      }

      const session = await response.json()
      if (!isValidRole(session.role)) {
        throw new Error('บัญชีนี้ไม่มีสิทธิ์การใช้งานที่ถูกต้อง')
      }

      setAuthError('')
      setUserRole(session.role)
      setAuthStatus('authenticated')
      navigate(homePathByRole[session.role], { replace: true })
      return true
    } catch (error) {
      const message = error instanceof ApiTimeoutError
        ? error.message
        : error instanceof TypeError
          ? 'เชื่อมต่อ Backend ไม่ได้ กรุณาตรวจสอบสถานะระบบ'
          : error.message
      setAuthError(message)
      setAuthStatus('error')
      throw new Error(message, { cause: error })
    }
  }

  async function handleLogout() {
    try {
      const response = await fetchWithTimeout('/api/auth/logout', { method: 'POST' })
      if (!response.ok) {
        throw new Error(`ออกจากระบบไม่สำเร็จ (HTTP ${response.status})`)
      }
    } catch (error) {
      const message = error instanceof ApiTimeoutError
        ? error.message
        : 'เชื่อมต่อระบบเพื่อออกจากระบบไม่ได้ กรุณาลองใหม่'
      throw new Error(message, { cause: error })
    }
    setUserRole(null)
    setAuthError('')
    setAuthStatus('unauthenticated')
  }

  if (authStatus === 'checking') {
    return (
      <main className="login-page">
        <p className="empty-state" role="status">
          กำลังตรวจสอบการเข้าสู่ระบบ...
        </p>
      </main>
    )
  }

  if (authStatus !== 'authenticated') {
    return (
      <Login
        onLogin={handleLogin}
        statusMessage={authError}
        onRetry={retryAuthCheck}
      />
    )
  }

  return (
    <OrangeFarmProvider key={userRole}>
      <AuthenticatedAppShell
        userRole={userRole}
        pageTitle={pageTitle}
        onLogout={handleLogout}
      />
    </OrangeFarmProvider>
  )
}

function App() {
  return <AppContent />
}

export default App
