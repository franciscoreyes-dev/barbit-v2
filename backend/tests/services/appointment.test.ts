import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../src/db/pool', () => ({ db: { query: vi.fn(), connect: vi.fn() } }))
vi.mock('../../src/services/notifications', () => ({ sendConfirmation: vi.fn() }))

import { db } from '../../src/db/pool'
import { sendConfirmation } from '../../src/services/notifications'
import {
  createAppointment, cancelAppointment, getBarberAppointments, getShopAppointments,
  updateAppointmentStatus, getCustomerAppointments,
} from '../../src/services/appointment'

const owner = { userId: 'owner', role: 'owner' as const, shopId: 'shop' }
const staff = { ...owner, userId: 'staff', role: 'barber' as const }
const customer = { customerId: 'customer', shopId: 'shop' }
const barber = { user_id: 'staff', shop_id: 'shop', timezone: 'Europe/Rome' }
const input = { barberId: 'barber', serviceId: 'service', startTime: '2025-03-17T00:00:00+01:00' }
const times = { start_time: new Date('2025-03-16T23:00Z'), end_time: new Date('2025-03-16T23:30Z') }
const utc = { start_time: '2025-03-16T23:00:00.000Z', end_time: '2025-03-16T23:30:00.000Z' }
const bookingRows = [
  [barber], [{ phone: '+39123' }], [{ duration_minutes: 30 }],
  [{ is_working: true, start_time: '00:00:00', end_time: '02:00:00' }],
  [], [{ id: 'appt', ...times }],
]
const query = vi.mocked(db.query)

function transaction(...responses: (unknown[] | Error)[]) {
  const client = {
    query: vi.fn().mockResolvedValue({ rows: [] }).mockResolvedValueOnce({ rows: [] }), // BEGIN
    release: vi.fn(),
  }
  for (const response of responses) {
    if (response instanceof Error) client.query.mockRejectedValueOnce(response)
    else client.query.mockResolvedValueOnce({ rows: response })
  }
  vi.mocked(db.connect).mockResolvedValue(client as any)
  return client
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2025-03-16T11:00Z'))
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('createAppointment', () => {
  it('rechecks the local day on one locked connection and waits for confirmation after commit', async () => {
    const client = transaction(...bookingRows)
    const events: string[] = []
    let finishDelivery!: () => void
    const delivery = new Promise<void>(resolve => { finishDelivery = resolve })
    vi.mocked(sendConfirmation).mockImplementation(async () => {
      events.push('sending')
      await delivery
      events.push('sent')
    })
    const result = createAppointment(input, customer).then(appointment => {
      events.push('returned')
      return appointment
    })
    await new Promise(resolve => setImmediate(resolve))
    expect(events).toEqual(['sending'])
    expect(client.query).toHaveBeenLastCalledWith('COMMIT')
    expect(client.release).toHaveBeenCalledBefore(vi.mocked(sendConfirmation))
    finishDelivery()
    expect(await result).toEqual({ id: 'appt', ...utc })
    expect(events).toEqual(['sending', 'sent', 'returned'])
    expect(query).not.toHaveBeenCalled()
    const calls = client.query.mock.calls
    expect(calls[0]).toEqual(['BEGIN'])
    expect(calls[1][0]).toContain('b.is_active = true')
    expect(calls[1][0]).toContain('FOR NO KEY UPDATE OF b FOR SHARE OF s')
    expect(calls[2][0]).toContain('shop_id = $2 FOR SHARE')
    expect(calls[2][1]).toEqual(['customer', 'shop'])
    expect(calls[3][0]).toContain('barber_id = $2 AND is_active = true FOR SHARE')
    expect(calls[3][1]).toEqual(['service', 'barber'])
    expect(calls[4][1]).toEqual(['barber', '2025-03-17', 1])
    expect(calls[5][1]).toEqual(['barber', utc.start_time, '2025-03-17T23:00:00.000Z'])
    expect(calls[6][0]).toContain('INSERT INTO appointments')
    expect(calls[6][1]).toEqual(['shop', 'barber', 'customer', 'service', utc.start_time, utc.end_time])
    expect(sendConfirmation).toHaveBeenCalledExactlyOnceWith('+39123', times.start_time, 'Europe/Rome')
  })

  it('returns the committed booking even if delivery fails', async () => {
    const client = transaction(...bookingRows)
    const log = vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.mocked(sendConfirmation).mockRejectedValue(new Error('delivery failure'))
    await expect(createAppointment(input, customer)).resolves.toEqual({ id: 'appt', ...utc })
    expect(client.query).toHaveBeenLastCalledWith('COMMIT')
    expect(log).toHaveBeenCalledOnce()
    expect(sendConfirmation).toHaveBeenCalledOnce()
  })

  it.each([
    ['inactive or absent barber', 0, [], 'BARBER_NOT_FOUND', 404],
    ['customer outside this shop', 1, [], 'FORBIDDEN', 403],
    ['inactive or unrelated service', 2, [], 'SERVICE_NOT_FOUND', 404],
    ['invalid duration', 2, [{ duration_minutes: 0 }], 'VALIDATION_ERROR', 422],
    ['closed day', 3, [], 'SLOT_TAKEN', 409],
    ['updated schedule', 3, [{ is_working: true, start_time: '00:05', end_time: '02:00' }], 'SLOT_TAKEN', 409],
    ['duplicate', 4, [times], 'SLOT_TAKEN', 409],
    ['overlap', 4, [{ ...times, start_time: new Date('2025-03-16T23:15Z') }], 'SLOT_TAKEN', 409],
  ] as const)('rejects %s without inserting or notifying', async (_, step, rows, code, statusCode) => {
    const responses: unknown[][] = [...bookingRows]
    responses[step] = [...rows]
    const client = transaction(...responses)
    await expect(createAppointment(input, customer)).rejects.toMatchObject({ code, statusCode })
    expect(client.query).not.toHaveBeenCalledWith(expect.stringContaining('INSERT'), expect.anything())
    expect(client.query).toHaveBeenLastCalledWith('ROLLBACK')
    expect(client.release).toHaveBeenCalledOnce()
    expect(sendConfirmation).not.toHaveBeenCalled()
  })

  it('rejects a token scoped to another shop', async () => {
    const client = transaction([barber])
    await expect(createAppointment(input, { ...customer, shopId: 'other' })).rejects.toMatchObject({ statusCode: 403 })
    expect(client.query).toHaveBeenLastCalledWith('ROLLBACK')
    expect(sendConfirmation).not.toHaveBeenCalled()
  })

  it.each(['2025-03-16T11:00:00Z', '2025-03-15T11:00:00Z', '2025-03-17T00:00:00'])(
    'rejects a nonfuture or offset-free start %s', async startTime => {
      const client = transaction(...bookingRows)
      await expect(createAppointment({ ...input, startTime }, customer)).rejects.toMatchObject({ statusCode: 422 })
      expect(client.query).not.toHaveBeenCalledWith('COMMIT')
      expect(sendConfirmation).not.toHaveBeenCalled()
    }
  )

  it.each(['+02:00', '+01:00'])('rejects either occurrence of an ambiguous start %s', async offset => {
    transaction(...bookingRows.slice(0, 3), [{ is_working: true, start_time: '01:00', end_time: '04:00' }], [])
    await expect(createAppointment({ ...input, startTime: '2025-10-26T02:00:00' + offset }, customer))
      .rejects.toMatchObject({ code: 'SLOT_TAKEN', statusCode: 409 })
    expect(sendConfirmation).not.toHaveBeenCalled()
  })

  it.each(['23P01', 'XX000'])('rolls back SQLSTATE %s and maps only exclusion violations', async sqlstate => {
    const failure = Object.assign(new Error('insert failed'), { code: sqlstate })
    const client = transaction(...bookingRows.slice(0, 5), failure)
    const result = createAppointment(input, customer)
    if (sqlstate === '23P01') await expect(result).rejects.toMatchObject({ code: 'SLOT_TAKEN', statusCode: 409 })
    else await expect(result).rejects.toBe(failure)
    expect(client.query).toHaveBeenLastCalledWith('ROLLBACK')
    expect(client.release).toHaveBeenCalledOnce()
    expect(sendConfirmation).not.toHaveBeenCalled()
  })
})

describe('cancelAppointment', () => {
  const appt = { ...times, shop_id: 'shop', customer_id: 'customer', status: 'confirmed' }

  it.each([
    [[], 'APPOINTMENT_NOT_FOUND', 404],
    [[{ ...appt, customer_id: 'other' }], 'FORBIDDEN', 403],
    [[{ ...appt, shop_id: 'other' }], 'FORBIDDEN', 403],
    [[{ ...appt, status: 'cancelled' }], 'APPOINTMENT_ALREADY_CANCELLED', 409],
    [[{ ...appt, status: 'completed' }], 'INVALID_STATUS_TRANSITION', 409],
    [[{ ...appt, status: 'no_show' }], 'INVALID_STATUS_TRANSITION', 409],
    [[{ ...appt, start_time: new Date(+times.start_time - 1) }], 'CANCELLATION_TOO_LATE', 409],
  ] as const)('rejects %j with %s', async (rows, code, statusCode) => {
    const client = transaction([...rows])
    await expect(cancelAppointment('appt', customer)).rejects.toMatchObject({ code, statusCode })
    expect(client.query.mock.calls[1][0]).toContain('FOR UPDATE')
    expect(client.query).toHaveBeenNthCalledWith(3, 'ROLLBACK')
  })

  it.each([0, 1])('cancels exactly 12h + %i ms before start while holding the row lock', async extra => {
    const client = transaction([{ ...appt, start_time: new Date(+times.start_time + extra) }])
    await cancelAppointment('appt', customer)
    expect(client.query.mock.calls[1][0]).toContain('FOR UPDATE')
    expect(client.query).toHaveBeenNthCalledWith(3, expect.stringContaining("SET status = 'cancelled'"), ['appt'])
    expect(client.query).toHaveBeenLastCalledWith('COMMIT')
  })
})

describe('customer history and staff calendars', () => {
  const row = { ...times, id: 'appt', service_name: 'Cut', price: '15.00', status: 'completed' }

  it('returns past and upcoming appointments with snapshot, timezone and UTC times for this customer and shop', async () => {
    query.mockResolvedValueOnce({ rows: [{ ...row, timezone: barber.timezone }] } as any)
    await expect(getCustomerAppointments(customer)).resolves.toEqual([{ ...row, timezone: barber.timezone, ...utc }])
    const [sql, params] = query.mock.calls[0]
    expect(sql).toContain('s.timezone')
    expect(sql).toContain('a.service_name, a.service_price AS price')
    expect(sql).not.toContain('now()')
    expect(params).toEqual(['customer', 'shop'])
  })

  it.each([owner, staff])('authorizes $role for the barber calendar and uses local day bounds', async user => {
    query.mockResolvedValueOnce({ rows: [barber] } as any).mockResolvedValueOnce({ rows: [row] } as any)
    await expect(getBarberAppointments('barber', '2025-03-17', user)).resolves.toEqual([{ ...row, ...utc }])
    const [sql, params] = query.mock.calls[1]
    expect(sql).toContain('a.start_time >= $3 AND a.start_time < $4')
    expect(sql).toContain('a.service_price AS price')
    expect(params).toEqual(['barber', 'shop', utc.start_time, '2025-03-17T23:00:00.000Z'])
  })

  it.each([[[], 404], [[{ ...barber, user_id: 'other' }], 403], [[{ ...barber, shop_id: 'other' }], 403]] as const)(
    'guards barber calendar %j', async (rows, statusCode) => {
      query.mockResolvedValueOnce({ rows } as any)
      await expect(getBarberAppointments('barber', '2025-03-17', staff)).rejects.toMatchObject({ statusCode })
    }
  )

  it('scopes the shop calendar to a 23-hour local day', async () => {
    const summer = { start_time: new Date('2025-03-29T23:00Z'), end_time: new Date('2025-03-29T23:30Z') }
    query.mockResolvedValueOnce({ rows: [barber] } as any).mockResolvedValueOnce({ rows: [{ ...row, ...summer }] } as any)
    await expect(getShopAppointments('shop', '2025-03-30', owner)).resolves.toEqual([
      { ...row, start_time: '2025-03-29T23:00:00.000Z', end_time: '2025-03-29T23:30:00.000Z' },
    ])
    const [sql, params] = query.mock.calls[1]
    expect(sql).toContain('a.start_time >= $2 AND a.start_time < $3')
    expect(sql).toContain('a.service_price AS price')
    expect(params).toEqual(['shop', '2025-03-29T23:00:00.000Z', '2025-03-30T22:00:00.000Z'])
  })

  it.each([staff, { ...owner, shopId: 'other' }])('forbids an unauthorized shop calendar %j', async user => {
    await expect(getShopAppointments('shop', '2025-03-17', user)).rejects.toMatchObject({ statusCode: 403 })
    expect(query).not.toHaveBeenCalled()
  })
})

describe('updateAppointmentStatus', () => {
  const appt = { ...barber, end_time: new Date('2025-03-16T11:00Z'), status: 'confirmed' }

  it.each([
    [[], 404],
    [[{ ...appt, shop_id: 'other' }], 403],
    [[{ ...appt, user_id: 'other' }], 403],
    [[{ ...appt, status: 'cancelled' }], 409],
    [[{ ...appt, status: 'completed' }], 409],
    [[{ ...appt, status: 'no_show' }], 409],
    [[{ ...appt, end_time: new Date(+appt.end_time + 1) }], 409],
  ] as const)('rejects %j with %i', async (rows, statusCode) => {
    const client = transaction([...rows])
    await expect(updateAppointmentStatus('appt', 'completed', staff)).rejects.toMatchObject({ statusCode })
    expect(client.query).toHaveBeenNthCalledWith(3, 'ROLLBACK')
  })

  it.each(['completed', 'no_show'] as const)('sets %s once the end time is reached', async status => {
    const client = transaction([appt])
    await updateAppointmentStatus('appt', status, owner)
    expect(client.query.mock.calls[1][0]).toContain('FOR UPDATE OF a')
    expect(client.query).toHaveBeenNthCalledWith(3, expect.stringContaining('UPDATE appointments SET status'), [status, 'appt'])
    expect(client.query).toHaveBeenLastCalledWith('COMMIT')
  })
})
