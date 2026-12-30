import { useEffect, useRef } from 'react'

export function DotField() {
  const halo = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const light = halo.current!
    const grid = light.parentElement!
    const motion = window.matchMedia('(any-hover: hover) and (prefers-reduced-motion: no-preference) and (forced-colors: none)')
    let point: PointerEvent | undefined
    let frame = 0

    function draw() {
      frame = 0
      if (!point) return
      const bounds = grid.getBoundingClientRect()
      const x = point.clientX - bounds.left
      const y = point.clientY - bounds.top
      light.style.transform = `translate(${x}px, ${y}px)`
      light.style.opacity = y >= 0 && y <= bounds.height ? '0.67' : '0'
    }
    function schedule() {
      if (point && !frame) frame = requestAnimationFrame(draw)
    }
    function hide() {
      point = undefined
      light.style.opacity = '0'
    }
    function move(event: PointerEvent) {
      if (!motion.matches || event.pointerType === 'touch') return hide()
      point = event
      schedule()
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('scroll', schedule, true)
    window.addEventListener('resize', schedule)
    window.addEventListener('blur', hide)
    document.documentElement.addEventListener('pointerleave', hide)
    motion.addEventListener('change', hide)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('scroll', schedule, true)
      window.removeEventListener('resize', schedule)
      window.removeEventListener('blur', hide)
      document.documentElement.removeEventListener('pointerleave', hide)
      motion.removeEventListener('change', hide)
    }
  }, [])

  return <div className="dot-field" aria-hidden="true">
    <div className="dot-ink"><div className="dot-halo" ref={halo} /></div>
  </div>
}
