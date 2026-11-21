import { Link, NavLink } from 'react-router-dom'

function Sidebar() {
  return (
    <aside className="sidebar">
      <Link className="brand" to="/">
        <span className="brand-mark" aria-hidden="true">
          ส
        </span>
        <span>สวนส้ม</span>
      </Link>
      <p className="nav-caption">เมนู</p>
      <nav className="main-nav" aria-label="เมนูหลัก">
        <NavLink to="/" end className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}>
          <span aria-hidden="true">⌂</span>
          ภาพรวม
        </NavLink>
        <NavLink
          to="/admin"
          className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
        >
          <span aria-hidden="true">＋</span>
          จัดการข้อมูล
        </NavLink>
      </nav>
      <p className="sidebar-footer">ระบบจัดการสวนส้ม</p>
    </aside>
  )
}

export default Sidebar
