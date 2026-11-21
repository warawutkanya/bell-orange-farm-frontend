import { Navigate } from 'react-router-dom'
import { canAccessPage, homePathByRole } from '../navigation/pages.js'

function RoleGuard({ role, page, children }) {
  if (!canAccessPage(role, page)) {
    return <Navigate to={homePathByRole[role] || '/monitor/tv'} replace />
  }

  return children
}

export default RoleGuard
