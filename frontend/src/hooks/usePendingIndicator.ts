import { useEffect, useState } from 'react'

// Delay only the visual indicator. The caller locks the action immediately.
export function usePendingIndicator(pending: boolean, minimum = 0, attempt = 0) {
  const [shown, setShown] = useState<{ attempt: number; until: number }>()
  useEffect(() => {
    if (pending) {
      if (shown?.attempt === attempt) return
      const timer = window.setTimeout(() => {
        setShown({ attempt, until: performance.now() + minimum })
      }, 150)
      return () => window.clearTimeout(timer)
    }
    if (!shown) return
    const timer = window.setTimeout(() => setShown(undefined), Math.max(0, shown.until - performance.now()))
    return () => window.clearTimeout(timer)
  }, [pending, attempt, minimum, shown])
  return shown?.attempt === attempt
}
