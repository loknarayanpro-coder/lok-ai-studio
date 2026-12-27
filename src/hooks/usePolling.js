import { useEffect, useRef } from 'react'

export function usePolling(callback, { enabled, intervalMs = 8000 }) {
  const savedCallback = useRef(callback)

  useEffect(() => {
    savedCallback.current = callback
  }, [callback])

  useEffect(() => {
    if (!enabled) return

    let timer = null
    let cancelled = false

    const tick = async () => {
      if (cancelled || document.visibilityState === 'hidden') return
      try {
        await savedCallback.current()
      } catch {
        // Error handling lives inside the callback
      }
    }

    timer = setInterval(tick, intervalMs)

    const onVisibility = () => {
      if (document.visibilityState === 'visible' && !cancelled) {
        tick()
      }
    }
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      cancelled = true
      if (timer) clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [enabled, intervalMs])
}
