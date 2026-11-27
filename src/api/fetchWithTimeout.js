export class ApiTimeoutError extends Error {
  constructor(timeoutMs, cause) {
    super(`Backend ไม่ตอบกลับภายใน ${Math.ceil(timeoutMs / 1000)} วินาที`, { cause })
    this.name = 'ApiTimeoutError'
  }
}

export async function fetchWithTimeout(input, options = {}, timeoutMs = 12_000) {
  const controller = new AbortController()
  const callerSignal = options.signal
  let timedOut = false
  const timeoutId = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, timeoutMs)
  const abortFromCaller = () => controller.abort(callerSignal.reason)

  if (callerSignal?.aborted) {
    abortFromCaller()
  } else {
    callerSignal?.addEventListener('abort', abortFromCaller, { once: true })
  }

  try {
    return await fetch(input, { ...options, signal: controller.signal })
  } catch (error) {
    if (timedOut) {
      throw new ApiTimeoutError(timeoutMs, error)
    }
    throw error
  } finally {
    clearTimeout(timeoutId)
    callerSignal?.removeEventListener('abort', abortFromCaller)
  }
}
