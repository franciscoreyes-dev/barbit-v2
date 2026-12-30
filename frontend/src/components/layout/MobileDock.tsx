import { createContext, useContext, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

export interface Dock {
  element: HTMLElement
  mobile: boolean
}

export const DockTarget = createContext<Dock | null>(null)

export function StaffNavigation({ children }: { children: ReactNode }) {
  const target = useContext(DockTarget)
  return target ? createPortal(children, target.element) : children
}

// Booking actions stay inline on larger screens.
export function BookingBar({ children }: { children: ReactNode }) {
  const target = useContext(DockTarget)
  const bar = <div className="booking-bar">{children}</div>
  return target?.mobile ? createPortal(bar, target.element) : bar
}
