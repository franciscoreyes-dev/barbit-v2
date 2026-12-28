import { describe, expect, it } from 'vitest'
import { calendarStart, canRecordOutcome, moveDay, toggleFilter, weekOf } from './calendar'
import { validHours, weeklyHours } from './schedule'

describe('staff calendar', () => {
  it('uses the booked day and falls back to the shop day for missing or invalid session dates', () => {
    const today = '2026-03-29'
    expect(calendarStart('2028-02-29', today)).toBe('2028-02-29')
    for (const bad of [null, '', '2026-02-29', '2026-13-01', '2026-03-28T22:00:00Z']) {
      expect(calendarStart(bad, today)).toBe(today)
    }
  })

  it('builds an inclusive Monday to Sunday range at the year boundary', () => {
    expect(weekOf('2027-01-03')).toEqual([
      '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03',
    ])
  })

  it('moves by calendar days across Europe/Rome clock changes', () => {
    expect(moveDay('2026-03-29', 1)).toBe('2026-03-30')
    expect(moveDay('2026-10-26', -1)).toBe('2026-10-25')
  })

  it('only allows confirmed appointments at or after their actual end instant', () => {
    const end_time = '2026-10-25T02:30:00+01:00'
    const now = Date.parse('2026-10-25T01:30:00Z')
    expect(canRecordOutcome({ end_time, status: 'confirmed' }, now - 1)).toBe(false)
    expect(canRecordOutcome({ end_time, status: 'confirmed' }, now)).toBe(true)
    for (const status of ['completed', 'no_show', 'cancelled'] as const) {
      expect(canRecordOutcome({ end_time, status }, now + 1)).toBe(false)
    }
  })

  it('isolates the first selected barber and returns to all after clearing or selecting everyone', () => {
    expect(toggleFilter([], 'alex', 3)).toEqual(['alex'])
    expect(toggleFilter(['alex'], 'sam', 3)).toEqual(['alex', 'sam'])
    expect(toggleFilter(['alex'], 'alex', 3)).toEqual([])
    expect(toggleFilter(['alex', 'sam'], 'jo', 3)).toEqual([])
  })
})

describe('weekly schedule', () => {
  it('suggests weekdays only for a new schedule', () => {
    const hours = weeklyHours([])
    expect(hours.map(row => row.day_of_week)).toEqual([1, 2, 3, 4, 5, 6, 0])
    expect(hours.filter(row => row.is_working)).toHaveLength(5)
  })

  it('fills missing rows without silently opening additional days', () => {
    const hours = weeklyHours([{ day_of_week: 0, is_working: true, start_time: '10:00:00', end_time: '16:00:00' }])
    expect(hours).toHaveLength(7)
    expect(hours.filter(row => row.is_working)).toEqual([{ day_of_week: 0, is_working: true, start_time: '10:00', end_time: '16:00' }])
  })

  it('requires both times and a positive interval', () => {
    expect(validHours('08:00', '18:00')).toBe(true)
    expect(validHours('', '18:00')).toBe(false)
    expect(validHours('18:00', '18:00')).toBe(false)
    expect(validHours('20:00', '18:00')).toBe(false)
  })
})
