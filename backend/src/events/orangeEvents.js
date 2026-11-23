import { EventEmitter } from 'node:events'

const orangeEvents = new EventEmitter()

export const orderEventTypes = Object.freeze({
  created: 'ORDER_CREATED',
  statusChanged: 'ORDER_STATUS_CHANGED',
  cancelled: 'ORDER_CANCELLED',
})

export default orangeEvents
