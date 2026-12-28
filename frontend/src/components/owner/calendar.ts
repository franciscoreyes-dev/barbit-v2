import type { ApiBarberAppointment } from '@/types'

// Calendar arithmetic uses civil dates only. UTC keeps browser DST out of day changes.
export function moveDay(day: string, offset: number) {
  const date = new Date(day + 'T00:00:00Z')
  date.setUTCDate(date.getUTCDate() + offset)
  return date.toISOString().slice(0, 10)
}

export function weekOf(day: string) {
  const mondayOffset = (new Date(day + 'T00:00:00Z').getUTCDay() + 6) % 7
  return Array.from({ length: 7 }, (_, index) => moveDay(day, index - mondayOffset))
}

export function calendarStart(stored: string | null, today: string) {
  return stored && /^\d{4}-\d{2}-\d{2}$/.test(stored) &&
    Number.isFinite(Date.parse(stored)) && moveDay(stored, 0) === stored ? stored : today
}

export function canRecordOutcome(appt: Pick<ApiBarberAppointment, 'status' | 'end_time'>, now: number) {
  return appt.status === 'confirmed' && Date.parse(appt.end_time) <= now
}

export function toggleFilter(current: string[], id: string, total: number) {
  const next = current.includes(id) ? current.filter(item => item !== id) : [...current, id]
  return next.length === total ? [] : next
}
