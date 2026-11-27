export const allRoles = ['admin', 'order_taker', 'staff']
export const adminRoles = ['admin']
export const adminAndStaffRoles = ['admin', 'staff']

export function hasRole(role, allowedRoles) {
  return allowedRoles.includes(role)
}

export function requireRole(role, allowedRoles, notifyDenied) {
  if (hasRole(role, allowedRoles)) {
    return true
  }

  notifyDenied('คุณไม่มีสิทธิ์ดำเนินการนี้')
  return false
}
