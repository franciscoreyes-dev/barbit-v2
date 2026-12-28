import { locale } from '@/lib/i18n'
import type { ApiAppointment, ApiBarberService } from '@/types'

export interface Booking {
  shopId: string
  slug: string
  shopName: string
  timezone: string
  barberId: string
  barberName: string
  service: ApiBarberService
  startTime: string
}

export interface Draft extends Booking {
  phone: string
  customerName?: string
}

export function bookingUrl(barberId: string, slug: string, confirm = false) {
  return `/book/${encodeURIComponent(barberId)}${confirm ? '/confirm' : ''}${slug ? '?shop=' + encodeURIComponent(slug) : ''}`
}

export function canCancel(appointment: Pick<ApiAppointment, 'start_time' | 'status'>, now: number) {
  return appointment.status === 'confirmed' && Date.parse(appointment.start_time) - now >= 12 * 60 * 60 * 1000
}

export function calendarDay(day: string, offset: number) {
  // Advance a civil date, independently of DST or the browser's timezone.
  const date = new Date(day + 'T00:00:00Z')
  date.setUTCDate(date.getUTCDate() + offset)
  return date.toISOString().slice(0, 10)
}

export function longDate(value: string, timeZone: string) {
  return new Intl.DateTimeFormat(locale, { timeZone, dateStyle: 'full' }).format(new Date(value))
}

export function price(value: string) {
  return new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR', minimumFractionDigits: 0 }).format(Number(value))
}

export function contactNumber(input: string) {
  const number = input.replace(/[\s()-]/g, '')
  return number.length >= 10 && /^\+?\d{9,15}$/.test(number) ? number : ''
}
