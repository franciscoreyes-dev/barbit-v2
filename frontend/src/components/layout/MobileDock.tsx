import { createContext, useContext, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

export const DockTarget = createContext<HTMLElement | null>(null)

// Keep the controls inline on desktop and outside the scrolling pane on phones.
export function MobileDock({ children }: { children: ReactNode }) {
  const target = useContext(DockTarget)
  return target ? createPortal(children, target) : children
}

export function BookingBar({ children }: { children: ReactNode }) {
  return <MobileDock><div className="booking-bar">{children}</div></MobileDock>
}
