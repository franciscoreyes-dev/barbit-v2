import { useLayoutEffect, useRef, type ReactNode } from 'react'

type Position = string | number

// Use ordered values (ISO dates or step indices). Filters have no direction.
export function usePanelMotion<T extends HTMLElement>(position: Position, loading = false, filter = '') {
  const ref = useRef<T>(null)
  const previous = useRef({ position, filter })

  useLayoutEffect(() => {
    const node = ref.current
    if (!node || loading) return
    const last = previous.current
    previous.current = { position, filter }
    if (position === last.position && filter === last.filter) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const direction = position === last.position ? 0 : position > last.position ? 1 : -1
    const distance = Math.min(42, window.innerWidth * .04)
    const animation = node.animate([
      { opacity: .16, translate: direction ? `${direction * distance}px 0` : '0 6px' },
      { opacity: 1, translate: '0 0' },
    ], { duration: direction ? 340 : 230, easing: 'cubic-bezier(.2,.8,.25,1)' })
    return () => animation.cancel()
  }, [position, loading, filter])

  return ref
}

interface Props {
  position: Position
  loading?: boolean
  filter?: string
  children: ReactNode
}

export function MotionPanel({ position, loading, filter, children }: Props) {
  const ref = usePanelMotion<HTMLDivElement>(position, loading, filter)
  // Keep the last result height while the next date is fetching.
  const height = useRef(0)
  useLayoutEffect(() => {
    const node = ref.current
    if (!node || loading === undefined) return
    if (loading && height.current) {
      node.style.height = height.current + 'px'
      return () => { node.style.height = '' }
    }
    if (!loading) {
      const observer = new ResizeObserver(() => { height.current = node.offsetHeight })
      observer.observe(node)
      return () => observer.disconnect()
    }
  }, [loading, ref])

  return (
    <div className="motion-viewport" aria-busy={loading}>
      <div ref={ref}>{children}</div>
    </div>
  )
}
