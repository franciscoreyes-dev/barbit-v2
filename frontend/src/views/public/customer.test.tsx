import { renderToStaticMarkup } from 'react-dom/server'
import { StaticRouter } from 'react-router-dom'
import { Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ReactElement } from 'react'
import { bookingUrl, calendarDay, canCancel, contactNumber, type Draft } from './customer'
import { shopDay } from '@/lib/i18n'
import HomeView from './HomeView'
import ShopView from './ShopView'
import BookingView from './BookingView'
import OtpView from './OtpView'
import MyAppointmentsView from './MyAppointmentsView'
import TimePicker from './TimePicker'

const mode = vi.hoisted(() => {
  vi.stubGlobal('localStorage', { getItem: () => 'en' })
  return { demo: true }
})

afterEach(() => { mode.demo = true })

vi.mock('@/lib/demo', () => ({
  get isDemo() { return mode.demo },
  getDemo: () => mode.demo ? { sessionId: 'visitor', shopId: 'shop', slug: 'officina', barberId: 'first', role: 'customer', token: 'demo' } : null,
  customerToken: () => {
    const encode = (claims: object) => btoa(JSON.stringify(claims)).replace(/=+$/, '')
    return `${encode({ alg: 'none' })}.${encode({ customerId: 'verified' })}.`
  },
  selectedDay: vi.fn(),
  saveCustomer: vi.fn(),
}))

const service = { id: 'cut', barber_id: 'first', name: 'Classic Cut', duration_minutes: 30, is_active: true, price: '25.00' }
const shop = { id: 'shop', slug: 'officina', name: 'Officina Barber', city: 'Milan', timezone: 'Europe/Rome' }
const draft: Draft = {
  barberId: 'first', barberName: 'Marco', shopId: shop.id, slug: shop.slug, timezone: shop.timezone, shopName: shop.name,
  service, startTime: '2099-03-01T23:15:00Z', phone: '+390000000000',
}

function render(view: ReactElement, route: string, path: string, state?: object) {
  const { pathname, search } = new URL(path, 'https://example.test')
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnMount: false } } })
  client.setQueryData(['shops', 'search', { q: '', city: '' }], [
    { ...shop, id: 'other', slug: 'darsena', name: 'Studio Darsena' }, shop,
  ])
  client.setQueryData(['shops', shop.slug], {
    shop,
    barbers: [
      { id: 'second', name: 'Luca', is_active: true, services: [service] },
      { id: 'first', name: 'Marco', is_active: true, services: [service] },
    ],
  })
  client.setQueryData(['barbers', 'first', 'services'], [service, { ...service, id: 'old', name: 'Archived', is_active: false }])
  client.setQueryData(['barbers', 'first', 'slots', { date: '2099-03-02', serviceId: 'cut' }], [draft.startTime, '2099-03-02T09:00:00Z'])
  client.setQueryData(['demo', 'inbox', 'visitor'], [
    { kind: 'confirmation' }, { kind: 'otp', code: '246810' }, { kind: 'otp', code: '111111' },
  ])
  client.setQueryData(['appointments', 'mine', 'verified'], [
    { id: 'one', start_time: draft.startTime, end_time: '2099-03-01T23:45:00Z', status: 'confirmed', timezone: shop.timezone, service_name: service.name },
  ])
  const html = renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <StaticRouter location={{ pathname, search, state }}>
        <Routes><Route path={route} element={view} /></Routes>
      </StaticRouter>
    </QueryClientProvider>,
  )
  client.clear()
  return html
}

describe('customer journey', () => {
  it('shows the visitor’s own shop before searching', () => {
    const html = render(<HomeView />, '/explore', '/explore')
    expect(html).toContain('Officina Barber')
    expect(html).toContain('Studio Darsena')
    expect(html.indexOf('Officina Barber')).toBeLessThan(html.indexOf('Studio Darsena'))
    expect(html).toContain('href="/shop/officina"')
    expect(html).toContain('role="search"')
  })

  it('places the session barber first without choosing for the customer', () => {
    const html = render(<ShopView />, '/shop/:slug', '/shop/officina')
    expect(html).toContain('Classic Cut')
    expect(html.match(/type="radio"/g)).toHaveLength(3)
    expect(html).not.toContain('checked=')
    expect(html).toContain('class="shop-book" disabled=""')
    expect(html).not.toContain('Compare designs')
    expect(html.indexOf('Marco')).toBeLessThan(html.indexOf('Luca'))
  })

  it('loads active services even when opened without navigation state', () => {
    const html = render(<BookingView />, '/book/:barberId', '/book/first')
    expect(html).toContain('Classic Cut')
    expect(html).not.toContain('Archived')
  })

  it('carries a selected shop service into the time picker', () => {
    const html = render(<BookingView />, '/book/:barberId', '/book/first?shop=officina&service=cut')
    expect(html).toContain('Choose a date and time')
    expect(html).toContain('Classic Cut')
  })

  it('falls back to service selection when a selected offer is no longer active', () => {
    const html = render(<BookingView />, '/book/:barberId', '/book/first?shop=officina&service=old')
    expect(html).toContain('Choose a service')
    expect(html).toContain('/shop/officina')
    expect(html).not.toContain('Archived')
  })

  it('resolves a shared booking link without a demo session or router state', () => {
    mode.demo = false
    const html = render(<BookingView />, '/book/:barberId', bookingUrl('first', shop.slug))
    expect(html).toContain('Classic Cut')
    expect(html).toContain('Officina Barber')
  })

  it('rejects a barber outside this shop', () => {
    const html = render(<BookingView />, '/book/:barberId', '/book/unknown')
    expect(html).toContain('role="alert"')
    expect(html).not.toContain('Classic Cut')
  })

  it('offers the newest local OTP and shows the shop day across UTC midnight', () => {
    const html = render(<OtpView />, '/book/:barberId/confirm', '/book/first/confirm', { draft })
    expect(html).toContain('Use code')
    expect(html).toContain('246810')
    expect(html).not.toContain('111111')
    expect(html).not.toContain(draft.phone)
    expect(html).toContain('2 March 2099')
    expect(html).toContain('00:15')
  })

  it('keeps codes out of the regular SMS flow', () => {
    mode.demo = false
    const html = render(<OtpView />, '/book/:barberId/confirm', '/book/first/confirm', { draft })
    expect(html).toContain(draft.phone)
    expect(html).not.toContain('Use code')
    expect(html).not.toContain('246810')
  })

  it('does not present a second submission on receipt reload', () => {
    const html = render(<OtpView />, '/book/:barberId/confirm', '/book/first/confirm', { receipt: draft })
    expect(html).toContain('Booking confirmed!')
    expect(html).not.toContain('Confirm booking')
    expect(html).toContain('href="/mine"')
  })

  it('keeps the service but excludes the conflicting time from cached availability', () => {
    const html = render(<TimePicker booking={draft} day="2099-03-02" taken="2099-03-02T00:15:00+01:00" onDay={vi.fn()} onContinue={vi.fn()} />, '/', '/')
    expect(html).toContain('10:00')
    expect(html).toMatch(/aria-pressed="true"[^>]+2 March 2099/)
    expect(html).not.toContain('00:15')
  })

  it('uses the verified customer’s history with local start and end times', () => {
    const html = render(<MyAppointmentsView />, '/mine', '/mine')
    expect(html).toContain('00:15 – 00:45')
    expect(html).toContain('Cancel appointment')
  })
})

describe('booking rules', () => {
  it('allows cancellation exactly twelve elapsed hours ahead across DST', () => {
    const item = { status: 'confirmed' as const, start_time: '2027-03-28T10:00:00+02:00' }
    const now = Date.parse('2027-03-27T21:00:00+01:00')
    expect(canCancel(item, now)).toBe(true)
    expect(canCancel(item, now + 1)).toBe(false)
    expect(canCancel({ ...item, status: 'cancelled' }, now)).toBe(false)
  })

  it('moves through calendar days despite daylight saving and year changes', () => {
    expect(shopDay(shop.timezone, new Date(draft.startTime))).toBe('2099-03-02')
    expect(calendarDay('2027-10-31', 1)).toBe('2027-11-01')
    expect(calendarDay('2027-12-31', 1)).toBe('2028-01-01')
    expect(calendarDay('2028-02-28', 1)).toBe('2028-02-29')
  })

  it('normalizes formatted phone numbers and rejects invalid input', () => {
    expect(contactNumber(' +39 (333) 123-4567 ')).toBe('+393331234567')
    expect(contactNumber('12345')).toBe('')
    expect(contactNumber('333-123-4567x')).toBe('')
  })
})
