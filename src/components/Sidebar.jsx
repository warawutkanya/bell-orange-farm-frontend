import { Link, NavLink } from 'react-router-dom'

function Sidebar() {
  return (
    <aside className="sidebar">
      <Link className="brand" to="/">
        <span className="brand-mark" aria-hidden="true">
          O
        </span>
        <span>Orange Farm</span>
      </Link>
      <p className="nav-caption">WORKSPACE</p>
      <nav className="main-nav" aria-label="Main navigation">
        <NavLink to="/" end className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}>
          <span aria-hidden="true">⌂</span>
          Dashboard
        </NavLink>
        <NavLink
          to="/admin"
          className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
        >
          <span aria-hidden="true">＋</span>
          Admin
        </NavLink>
      </nav>
      <p className="sidebar-footer">Orange Farm Management</p>
    </aside>
  )
}

export default Sidebar
