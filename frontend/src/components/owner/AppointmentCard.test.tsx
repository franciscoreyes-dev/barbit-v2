import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ApiShopAppointment } from '@/types'

vi.mock('@/lib/demo', () => ({ isDemo: true }))
vi.mock('@/components/layout/StaffLayout', () => ({ useStaffShop: () => ({ timezone: 'Europe/Rome' }) }))
vi.mock('@/hooks/useAppointments', () => ({ useUpdateAppointmentStatus: () => ({}) }))

const appointment: ApiShopAppointment = {
  id: 'a', barber_id: 'b', barber_name: 'Alex', customer_name: 'Sam',
  customer_phone: '+3900000', service_name: 'Cut', price: '24.50',
  start_time: '2026-03-29T08:00:00Z', end_time: '2026-03-29T08:30:00Z',
  duration_minutes: 30, status: 'confirmed',
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.resetModules()
})

describe('staff appointment cards', () => {
  it.each([
    { language: 'en', action: 'Complete', status: 'Confirmed' },
    { language: 'it', action: 'Completa', status: 'Confermato' },
  ])('uses the shop clock and gates both actions in $language', async ({ language, action, status }) => {
    vi.stubGlobal('localStorage', { getItem: () => language })
    vi.useFakeTimers()
    const { AppointmentCard } = await import('./AppointmentCard')
    const card = (appt = appointment, compact = false) => renderToStaticMarkup(
      <AppointmentCard appt={appt} compact={compact} refresh={vi.fn()} />
    )
    vi.setSystemTime(new Date('2026-03-29T08:29:59Z'))
    expect(card()).toContain('10:00')
    expect(card()).toContain(status)
    expect(card()).toContain('tel:+3900000')
    expect(card()).not.toContain('<button')
    vi.setSystemTime(new Date(appointment.end_time))
    expect(card()).toContain(action)
    expect(card(appointment, true).match(/<button/g)).toHaveLength(2)
    expect(card({ ...appointment, status: 'completed' })).not.toContain('<button')
  })
})
