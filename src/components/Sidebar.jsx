import { Link, NavLink, useLocation } from 'react-router-dom'
import { canAccessPage, pageGroups, roleLabels } from '../navigation/pages.js'

function Sidebar({ role }) {
  const { pathname } = useLocation()
  const visibleGroups = pageGroups
    .map((group) => ({
      ...group,
      pages: group.pages.filter((page) => canAccessPage(role, page)),
    }))
    .filter((group) => group.pages.length > 0)

  return (
    <aside className="sidebar">
      <Link className="brand" to="/">
        <span className="brand-mark" aria-hidden="true">
          ส
        </span>
        <span>สวนส้ม</span>
      </Link>
      <nav className="main-nav" aria-label="เมนูหลัก">
        {visibleGroups.map((group) => (
          <details
            className="nav-group"
            key={group.id}
            open={group.pages.some((page) => page.path === pathname)}
          >
            <summary className="nav-group-title">{group.title}</summary>
            <div className="nav-group-links">
              {group.pages.map((page) => (
                <NavLink
                  to={page.path}
                  key={page.path}
                  className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
                >
                  {page.title}
                </NavLink>
              ))}
            </div>
          </details>
        ))}
      </nav>
      <p className="sidebar-footer">สิทธิ์: {roleLabels[role] || role}</p>
    </aside>
  )
}

export default Sidebar
