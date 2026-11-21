import { createContext } from 'react'

export const OrangeFarmContext = createContext(null)

export function getDateKey(date) {
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
  return localDate.toISOString().slice(0, 10)
}

export function getTodayDateKey() {
  return getDateKey(new Date())
}
