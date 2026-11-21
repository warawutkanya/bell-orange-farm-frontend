import { useContext } from 'react'
import { OrangeFarmContext } from './orangeFarmState.js'

export function useOrangeFarm() {
  const context = useContext(OrangeFarmContext)
  if (!context) {
    throw new Error('useOrangeFarm ต้องใช้ภายใน OrangeFarmProvider')
  }
  return context
}
