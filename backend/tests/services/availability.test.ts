import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../src/db/pool', () => ({ db: { query: vi.fn(), connect: vi.fn() } }))

import { db } from '../../src/db/pool'
import {
  getSchedule, upsertSchedule, getExceptions, addException, deleteException, getAvailableSlots,
} from '../../src/services/availability'

const ownerUser = { userId: 'owner-1', role: 'owner' as const, shopId: 'shop-1' }
const barberUser = { userId: 'user-1', role: 'barber' as const, shopId: 'shop-1' }
const barber = { user_id: 'user-1', shop_id: 'shop-1', timezone: 'Europe/Rome' }
const query = vi.mocked(db.query)

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2025-01-01T00:00Z'))
})
afterEach(() => { vi.useRealTimers() })

describe('getSchedule', () => {
  it('returns schedule days ordered by day_of_week', async () => {
    const rows = [
      { day_of_week: 0, start_time: '09:00', end_time: '18:00', is_working: false },
      { day_of_week: 1, start_time: '09:00', end_time: '18:00', is_working: true },
    ]
    vi.mocked(db.query).mockResolvedValueOnce({ rows, rowCount: 2 } as any)

    const result = await getSchedule('b-1')
    expect(result).toEqual(rows)
    expect(vi.mocked(db.query).mock.calls[0][0]).toContain('ORDER BY day_of_week')
    expect(vi.mocked(db.query).mock.calls[0][1]).toEqual(['b-1'])
  })

  it('returns empty array when no schedule exists', async () => {
    vi.mocked(db.query).mockResolvedValueOnce({ rows: [], rowCount: 0 } as any)

    const result = await getSchedule('b-1')
    expect(result).toEqual([])
  })
})

describe('schedule and exception writes', () => {
  const days = [
    { day_of_week: 1, start_time: '09:00', end_time: '18:00', is_working: true },
    { day_of_week: 2, start_time: '09:00', end_time: '17:00', is_working: false },
  ]
  const date = '2025-03-15'
  function transaction(rows: unknown[] = [barber]) {
    const client = {
      query: vi.fn().mockResolvedValue({ rows: [] })
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows }),
      release: vi.fn(),
    }
    vi.mocked(db.connect).mockResolvedValue(client as any)
    return client
  }

  it.each([
    ['weekly schedule', () => upsertSchedule('b-1', barberUser, days)],
    ['exception', () => addException('b-1', barberUser, { date, is_off: true })],
    ['deletion', () => deleteException('b-1', date, barberUser)],
  ] as const)('locks the same active barber before %s changes', async (_, write) => {
    const client = transaction()
    await write()
    expect(query).not.toHaveBeenCalled()
    expect(client.query).toHaveBeenNthCalledWith(1, 'BEGIN')
    expect(client.query).toHaveBeenNthCalledWith(2, expect.stringContaining('FOR NO KEY UPDATE OF b'), ['b-1'])
    expect(client.query).toHaveBeenLastCalledWith('COMMIT')
    expect(client.release).toHaveBeenCalledOnce()
  })

  describe.each([
    ['weekly schedule', (user: typeof barberUser | typeof ownerUser) => upsertSchedule('b-1', user, days)],
    ['exception', (user: typeof barberUser | typeof ownerUser) => addException('b-1', user, { date, is_off: true })],
    ['deletion', (user: typeof barberUser | typeof ownerUser) => deleteException('b-1', date, user)],
  ] as const)('guards %s', (_, write) => {
    it.each([
      [[], ownerUser, 'BARBER_NOT_FOUND'],
      [[{ ...barber, shop_id: 'shop-2' }], ownerUser, 'FORBIDDEN'],
      [[{ ...barber, user_id: 'another' }], barberUser, 'FORBIDDEN'],
      [[{ ...barber, shop_id: 'shop-2' }], barberUser, 'FORBIDDEN'],
    ] as const)('rejects %j for %j', async (rows, user, code) => {
      const client = transaction([...rows])
      await expect(write(user)).rejects.toThrow(code)
      expect(client.query).toHaveBeenNthCalledWith(3, 'ROLLBACK')
      expect(client.release).toHaveBeenCalledOnce()
    })
  })

  it('lets the owner replace the schedule in order', async () => {
    const client = transaction()
    await upsertSchedule('b-1', ownerUser, days)
    expect(client.query).toHaveBeenNthCalledWith(3, expect.stringContaining('DELETE FROM weekly_schedule'), ['b-1'])
    for (const [i, day] of days.entries()) {
      expect(client.query).toHaveBeenNthCalledWith(i + 4, expect.stringContaining('INSERT INTO weekly_schedule'),
        ['b-1', day.day_of_week, day.start_time, day.end_time, day.is_working])
    }
    expect(client.query).toHaveBeenNthCalledWith(6, 'COMMIT')
  })

  it('rolls back the deletion when an insert fails', async () => {
    const client = transaction()
    client.query.mockResolvedValueOnce({ rows: [] }).mockRejectedValueOnce(new Error('DB error'))
    await expect(upsertSchedule('b-1', barberUser, days)).rejects.toThrow('DB error')
    expect(client.query).toHaveBeenLastCalledWith('ROLLBACK')
    expect(client.release).toHaveBeenCalledOnce()
  })

  it('upserts a day off with null defaults', async () => {
    const client = transaction()
    await addException('b-1', ownerUser, { date, is_off: true })
    expect(client.query).toHaveBeenNthCalledWith(3, expect.stringContaining('ON CONFLICT'),
      ['b-1', date, true, null, null, null])
  })

  it('upserts an exceptional opening with a private reason', async () => {
    const client = transaction()
    await addException('b-1', ownerUser, { date, is_off: false, start_time: '10:00', end_time: '16:00', reason: 'Extra' })
    expect(client.query).toHaveBeenNthCalledWith(3, expect.stringContaining('INSERT INTO schedule_exceptions'),
      ['b-1', date, false, '10:00', '16:00', 'Extra'])
  })

  it('allows the owner to delete the exception for just that date', async () => {
    const client = transaction()
    await deleteException('b-1', date, ownerUser)
    expect(client.query).toHaveBeenNthCalledWith(3, expect.stringContaining('DELETE FROM schedule_exceptions'), ['b-1', date])
  })
})

describe('getExceptions', () => {
  it.each([barberUser, ownerUser])('returns local dates without host conversion for $role', async user => {
    const row = { date: '2025-03-10', start_time: '10:00:00', end_time: '16:00:00', reason: 'Extra', is_off: false }
    query.mockResolvedValueOnce({ rows: [barber] } as any).mockResolvedValueOnce({ rows: [row] } as any)
    await expect(getExceptions('b-1', user)).resolves.toEqual([{ ...row, start_time: '10:00', end_time: '16:00' }])
    const [sql, params] = query.mock.calls[1]
    expect(sql).toContain("to_char(date, 'YYYY-MM-DD')")
    expect(sql).not.toContain('date >=')
    expect(sql).not.toContain('date <=')
    expect(params).toEqual(['b-1'])
  })

  it('filters both endpoints inclusively', async () => {
    query.mockResolvedValueOnce({ rows: [barber] } as any).mockResolvedValueOnce({ rows: [] } as any)
    await getExceptions('b-1', ownerUser, '2025-03-01', '2025-03-31')
    expect(query).toHaveBeenLastCalledWith(expect.stringContaining('date >= $2 AND date <= $3'),
      ['b-1', '2025-03-01', '2025-03-31'])
  })

  it.each([{ ...ownerUser, shopId: 'other' }, { ...barberUser, userId: 'other' }])(
    'does not query private reasons for unauthorized %j', async user => {
      query.mockResolvedValueOnce({ rows: [barber] } as any)
      await expect(getExceptions('b-1', user)).rejects.toMatchObject({ statusCode: 403 })
      expect(query).toHaveBeenCalledOnce()
    }
  )
})

describe('getAvailableSlots', () => {
  const monday = '2025-03-17'
  const open = { start_time: '09:00:00', end_time: '12:00:00', is_working: true }
  function arrange(hours: unknown[] = [open], duration = 30, busy: unknown[] = []) {
    for (const rows of [[barber], [{ duration_minutes: duration }], hours, busy]) {
      query.mockResolvedValueOnce({ rows } as any)
    }
  }

  it('generates only complete 40-minute services, starting from the opening time', async () => {
    arrange([open], 40)
    await expect(getAvailableSlots('b-1', monday, 'svc')).resolves.toEqual([
      '2025-03-17T08:00:00.000Z', '2025-03-17T08:40:00.000Z', '2025-03-17T09:20:00.000Z', '2025-03-17T10:00:00.000Z',
    ])
    expect(query.mock.calls[0][0]).toContain('b.is_active = true')
    expect(query).toHaveBeenNthCalledWith(2, expect.stringContaining('barber_id = $2 AND is_active = true'), ['svc', 'b-1'])
    expect(query.mock.calls[2][1]).toEqual(['b-1', monday, 1])
  })

  it.each([
    { hours: [] }, { hours: [{ ...open, is_working: false }] },
    { hours: [{ is_working: false, start_time: null, end_time: null }] },
    { hours: [{ ...open, end_time: null }] },
  ])('returns no slots when closed or incomplete %j', async ({ hours }) => {
    arrange(hours)
    await expect(getAvailableSlots('b-1', monday, 'svc')).resolves.toEqual([])
    expect(query).toHaveBeenCalledTimes(3)
  })

  it('gives a Sunday exceptional opening precedence over a weekly closure or missing row', async () => {
    arrange([{ ...open, start_time: '14:00', end_time: '16:00' }], 60)
    await expect(getAvailableSlots('b-1', '2025-07-06', 'svc')).resolves.toEqual([
      '2025-07-06T12:00:00.000Z', '2025-07-06T13:00:00.000Z',
    ])
    const [sql, params] = query.mock.calls[2]
    expect(sql).toMatch(/NOT is_off AS is_working, 1 AS priority[\s\S]+schedule_exceptions[\s\S]+2 AS priority[\s\S]+weekly_schedule[\s\S]+ORDER BY priority LIMIT 1/)
    expect(params).toEqual(['b-1', '2025-07-06', 0])
  })

  it('keeps adjacent starts on each side of an occupied interval', async () => {
    arrange([open], 30, [{ start_time: new Date('2025-03-17T08:30Z'), end_time: new Date('2025-03-17T09:00Z') }])
    const slots = await getAvailableSlots('b-1', monday, 'svc')
    expect(slots).toHaveLength(5)
    expect(slots).not.toContain('2025-03-17T08:30:00.000Z')
    expect(slots).toContain('2025-03-17T08:00:00.000Z')
    expect(slots).toContain('2025-03-17T09:00:00.000Z')
  })

  it('includes occupied intervals from the prior day and local midnight in summer', async () => {
    arrange([{ ...open, start_time: '00:00', end_time: '01:00' }], 30,
      [{ start_time: new Date('2025-07-05T21:40Z'), end_time: new Date('2025-07-05T22:10Z') }])
    await expect(getAvailableSlots('b-1', '2025-07-06', 'svc')).resolves.toEqual(['2025-07-05T22:30:00.000Z'])
    const [sql, params] = query.mock.calls[3]
    expect(sql).toContain("status <> 'cancelled'")
    expect(sql).toContain('start_time < $3 AND end_time > $2')
    expect(params).toEqual(['b-1', '2025-07-05T22:00:00.000Z', '2025-07-06T22:00:00.000Z'])
  })

  it('excludes past starts and the current instant', async () => {
    vi.setSystemTime(new Date('2025-03-17T10:00:00Z'))
    arrange()
    await expect(getAvailableSlots('b-1', monday, 'svc')).resolves.toEqual(['2025-03-17T10:30:00.000Z'])
  })

  it.each([0, -1, 0.5])('rejects unsafe duration %i', async duration => {
    arrange([open], duration)
    await expect(getAvailableSlots('b-1', monday, 'svc')).rejects.toMatchObject({ statusCode: 422 })
    expect(query).toHaveBeenCalledTimes(2)
  })

  it('rejects inactive or absent barbers', async () => {
    query.mockResolvedValueOnce({ rows: [] } as any)
    await expect(getAvailableSlots('b-1', monday, 'svc')).rejects.toThrow('BARBER_NOT_FOUND')
  })

  it('rejects services not active for this barber', async () => {
    query.mockResolvedValueOnce({ rows: [barber] } as any).mockResolvedValueOnce({ rows: [] } as any)
    await expect(getAvailableSlots('b-1', monday, 'svc')).rejects.toThrow('SERVICE_NOT_FOUND')
  })
})
