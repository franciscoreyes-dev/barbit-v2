import { Temporal } from '@js-temporal/polyfill'
import { z } from 'zod'
import { AppError } from './errors'

export const shopDate = z.string().date().refine(value => !value.startsWith('0000'))
export const wallTime = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/)
export const appointmentTime = z.string().datetime({ offset: true }).refine(value => {
  try {
    const instant = Temporal.Instant.from(value)
    return instant.epochNanoseconds % 1_000_000n === 0n && !value.startsWith('0000')
  } catch {
    return false
  }
})

function validateTimezone(value: string) {
  // Legacy rows may contain null, an arbitrary string or a fixed UTC offset.
  if (!value || /^[+-]/.test(value)) throw new AppError('VALIDATION_ERROR', 422)
  try {
    new Intl.DateTimeFormat('en', { timeZone: value })
  } catch {
    throw new AppError('VALIDATION_ERROR', 422)
  }
}

export function shopDay(value: string | Temporal.Instant, timezone: string) {
  validateTimezone(timezone)
  const date = typeof value === 'string' ? value : value.toZonedDateTimeISO(timezone).toPlainDate().toString()
  if (!shopDate.safeParse(date).success) throw new AppError('VALIDATION_ERROR', 422)
  const day = Temporal.PlainDate.from(date)
  // Midnight can be skipped. Resolve each boundary separately, even on 23/25-hour days.
  const start = day.toZonedDateTime(timezone)
  const end = day.add({ days: 1 }).toZonedDateTime(timezone)
  return {
    day,
    date,
    weekday: day.dayOfWeek % 7,
    from: new Date(start.epochMilliseconds).toISOString(),
    until: new Date(end.epochMilliseconds).toISOString(),
  }
}

// Step on the wall clock, but reserve the actual elapsed service duration.
export function slotStarts(
  day: Temporal.PlainDate, timezone: string, opening: string, closing: string, duration: number,
): number[] {
  if (!Number.isInteger(duration) || duration <= 0) throw new AppError('VALIDATION_ERROR', 422)
  const first = day.toPlainDateTime(opening)
  const last = day.toPlainDateTime(closing)
  const close = last.toZonedDateTime(timezone, { disambiguation: 'earlier' })
  // If closing falls in a gap, the clock jumps past it at the transition.
  const limit = close.toPlainDateTime().equals(last) ? close : close.getTimeZoneTransition('next')!
  const starts: number[] = []
  for (let time = first; Temporal.PlainDateTime.compare(time, last) < 0; time = time.add({ minutes: duration })) {
    let start: number
    try {
      start = time.toZonedDateTime(timezone, { disambiguation: 'reject' }).epochMilliseconds
    } catch (error) {
      if (error instanceof RangeError) continue // Missing or repeated local start
      throw error
    }
    if (start + duration * 60_000 <= limit.epochMilliseconds) starts.push(start)
  }
  return starts
}
