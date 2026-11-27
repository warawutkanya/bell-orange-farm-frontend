import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ApiTimeoutError, fetchWithTimeout } from './fetchWithTimeout.js'

test('aborts a stalled API request and reports a timeout', async () => {
  const originalFetch = globalThis.fetch
  let requestSignal
  globalThis.fetch = (_input, options) => new Promise((_resolve, reject) => {
    requestSignal = options.signal
    requestSignal.addEventListener(
      'abort',
      () => reject(new DOMException('Aborted', 'AbortError')),
      { once: true },
    )
  })

  try {
    await assert.rejects(
      fetchWithTimeout('/api/auth/session', {}, 5),
      (error) => error instanceof ApiTimeoutError,
    )
    assert.equal(requestSignal.aborted, true)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('returns a successful API response before the timeout', async () => {
  const originalFetch = globalThis.fetch
  globalThis.fetch = async () => new Response('ok', { status: 200 })

  try {
    const response = await fetchWithTimeout('/api/health', {}, 100)
    assert.equal(response.status, 200)
    assert.equal(await response.text(), 'ok')
  } finally {
    globalThis.fetch = originalFetch
  }
})
