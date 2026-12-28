import { describe, expect, it } from 'vitest'
import { shopDay, slotStarts } from '../../src/lib/time'

const zone = 'Europe/Rome'

describe('shopDay', () => {
  it.each(['', 'Invalid/Timezone', '+01:00'])('rejects invalid shop timezone %s', timezone => {
    expect(() => shopDay('2025-03-17', timezone)).toThrow('VALIDATION_ERROR')
  })

  it.each([
    ['2025-01-06', '2025-01-05T23:00:00.000Z', '2025-01-06T23:00:00.000Z', 1],
    ['2025-07-07', '2025-07-06T22:00:00.000Z', '2025-07-07T22:00:00.000Z', 1],
    ['2025-03-30', '2025-03-29T23:00:00.000Z', '2025-03-30T22:00:00.000Z', 0],
    ['2025-10-26', '2025-10-25T22:00:00.000Z', '2025-10-26T23:00:00.000Z', 0],
  ] as const)('resolves %s from one local midnight to the next', (date, from, until, weekday) => {
    expect(shopDay(date, zone)).toMatchObject({ from, until, weekday })
  })

  it('resolves a skipped midnight to the first instant of the day', () => {
    expect(shopDay('2018-11-04', 'America/Sao_Paulo')).toMatchObject({
      from: '2018-11-04T03:00:00.000Z', until: '2018-11-05T02:00:00.000Z',
    })
  })

  it.each(['2025-02-29', '0000-01-01', '2026-04-31', '2027-01-01Z'])('rejects invalid date %s', date => {
    expect(() => shopDay(date, zone)).toThrow('VALIDATION_ERROR')
  })
})

describe('slotStarts', () => {
  function slots(date: string, start: string, end: string, duration: number) {
    return slotStarts(shopDay(date, zone).day, zone, start, end, duration).map(ms => new Date(ms).toISOString())
  }

  it('skips the spring gap and keeps the original local grid', () => {
    expect(slots('2025-03-30', '01:00', '04:00', 30)).toEqual([
      '2025-03-30T00:00:00.000Z', '2025-03-30T00:30:00.000Z',
      '2025-03-30T01:00:00.000Z', '2025-03-30T01:30:00.000Z',
    ])
  })

  it('does not let elapsed duration exceed closing across the spring gap', () => {
    expect(slots('2025-03-30', '01:30', '03:15', 60)).toEqual([])
    expect(slots('2025-03-30', '01:30', '02:30', 60)).toEqual([])
    expect(slots('2025-03-30', '01:30', '02:30', 30)).toEqual(['2025-03-30T00:30:00.000Z'])
  })

  it('omits both occurrences of ambiguous starts in autumn', () => {
    expect(slots('2025-10-26', '01:00', '04:00', 30)).toEqual([
      '2025-10-25T23:00:00.000Z', '2025-10-25T23:30:00.000Z',
      '2025-10-26T02:00:00.000Z', '2025-10-26T02:30:00.000Z',
    ])
  })
})
