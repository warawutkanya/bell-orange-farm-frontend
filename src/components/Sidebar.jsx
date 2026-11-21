import { Link, NavLink } from 'react-router-dom'
import { pageGroups, roleLabels } from '../navigation/pages.js'

function Sidebar({ role }) {
  const visibleGroups = pageGroups
    .map((group) => ({
      ...group,
      pages: group.pages.filter((page) => page.roles.includes(role)),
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
        {role === 'admin' && (
          <section className="nav-group">
            <h2 className="nav-group-title">ข้อมูลเดิม</h2>
            <div className="nav-group-links">
              <NavLink
                to="/"
                end
                className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
              >
                ภาพรวม
              </NavLink>
              <NavLink
                to="/admin"
                className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
              >
                จัดการข้อมูลส้ม
              </NavLink>
            </div>
          </section>
        )}
        {visibleGroups.map((group) => (
          <section className="nav-group" key={group.id}>
            <h2 className="nav-group-title">{group.title}</h2>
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
          </section>
        ))}
      </nav>
      <p className="sidebar-footer">สิทธิ์: {roleLabels[role] || role}</p>
    </aside>
  )
}

export default Sidebar
