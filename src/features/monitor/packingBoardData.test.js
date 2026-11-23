import assert from 'node:assert/strict'
import test from 'node:test'
import { getDailyPackingChannels } from './packingBoardData.js'

test('aggregates new daily orders into their channel totals', () => {
  const orders = [
    { date: '2026-11-21', channel: 'The Mall', orangeKg: 6, boxes: 2 },
    { date: '2026-11-21', channel: 'The Mall', orangeKg: 12, boxes: 4 },
    { date: '2026-11-20', channel: 'The Mall', orangeKg: 50, boxes: 10 },
    { date: '2026-11-21', channel: 'TikTok', orangeKg: 3, boxes: 1 },
    {
      date: '2026-11-21',
      channel: 'The Mall',
      orangeKg: 20,
      boxes: 4,
      preOrder: true,
      allocated: false,
    },
    {
      date: '2026-11-21',
      channel: 'The Mall',
      orangeKg: 5,
      boxes: 1,
      preOrder: true,
      allocated: true,
    },
    {
      date: '2026-11-21',
      channel: 'The Mall',
      orangeKg: 2,
      boxes: 0,
      transferredInKg: 3,
      transferredOutKg: 1,
    },
    {
      date: '2026-11-21',
      channel: 'The Mall',
      orangeKg: 100,
      boxes: 20,
      status: 'cancelled',
    },
  ]

  const channels = getDailyPackingChannels(orders, '2026-11-21')

  assert.deepEqual(channels.find((channel) => channel.name === 'The Mall'), {
    name: 'The Mall',
    orangeKg: 27,
    boxes: 7,
  })
  assert.deepEqual(channels.find((channel) => channel.name === 'TikTok'), {
    name: 'TikTok',
    orangeKg: 3,
    boxes: 1,
  })
})
