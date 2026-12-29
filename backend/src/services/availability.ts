import type { PoolClient, QueryResult, QueryResultRow } from 'pg'
import type { Temporal } from '@js-temporal/polyfill'
import { shopDay, slotStarts } from '../lib/time'
import { db } from '../db/pool'
import { AppError } from '../lib/errors'
import { OwnerBarberPayload } from '../lib/jwt'
import { authorizeBarberAccess } from '../lib/guard'

export interface ScheduleDay {
  day_of_week: number
  start_time: string
  end_time: string
  is_working: boolean
}

export interface ScheduleException {
  date: string
  is_off: boolean
  start_time: string | null
  end_time: string | null
  reason: string | null
}

export interface AddExceptionInput {
  date: string
  is_off: boolean
  start_time?: string | null
  end_time?: string | null
  reason?: string | null
}

export async function inTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await db.connect()
  try {
    await client.query('BEGIN')
    const result = await work(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}

interface Queryable {
  query<T extends QueryResultRow>(sql: string, values?: unknown[]): Promise<QueryResult<T>>
}

export async function getBarber(barberId: string, user?: OwnerBarberPayload, transaction?: PoolClient) {
  // Always acquire the same parent lock before reading or editing the schedule.
  // This also covers absent weekly rows and exceptions that do not yet exist.
  const source: Queryable = transaction ?? db
  const { rows } = await source.query<{
    user_id: string; shop_id: string; timezone: string
  }>(
    `SELECT b.user_id, b.shop_id, s.timezone FROM barbers b
     JOIN shops s ON s.id = b.shop_id
     WHERE b.id = $1 ${user?.role === 'owner' ? '' : 'AND b.is_active = true'}
     ${transaction ? 'FOR NO KEY UPDATE OF b FOR SHARE OF s' : ''}`,
    [barberId]
  )
  const barber = rows[0]
  if (!barber) throw new AppError('BARBER_NOT_FOUND', 404)
  if (user) {
    if (user.shopId !== barber.shop_id) throw new AppError('FORBIDDEN', 403)
    authorizeBarberAccess(barber, user)
  }
  return barber
}

function stripSeconds(time: string): string {
  return time.slice(0, 5)
}

export async function getSchedule(barberId: string): Promise<ScheduleDay[]> {
  const res = await db.query(
    `SELECT day_of_week, start_time, end_time, is_working FROM weekly_schedule WHERE barber_id = $1 ORDER BY day_of_week`,
    [barberId]
  )
  return (res.rows as ScheduleDay[]).map(row => ({
    ...row,
    start_time: stripSeconds(row.start_time),
    end_time: stripSeconds(row.end_time),
  }))
}

export async function upsertSchedule(
  barberId: string,
  user: OwnerBarberPayload,
  days: ScheduleDay[]
): Promise<void> {
  await inTransaction(async client => {
    await getBarber(barberId, user, client)
    await client.query(`DELETE FROM weekly_schedule WHERE barber_id = $1`, [barberId])
    for (const day of days) {
      await client.query(
        `INSERT INTO weekly_schedule (barber_id, day_of_week, start_time, end_time, is_working) VALUES ($1, $2, $3, $4, $5)`,
        [barberId, day.day_of_week, day.start_time, day.end_time, day.is_working]
      )
    }
  })
}

export async function getExceptions(
  barberId: string,
  user: OwnerBarberPayload,
  from?: string,
  to?: string
): Promise<ScheduleException[]> {
  await getBarber(barberId, user)
  const conditions: string[] = ['barber_id = $1']
  const params: unknown[] = [barberId]

  if (from !== undefined) {
    params.push(from)
    conditions.push(`date >= $${params.length}`)
  }
  if (to !== undefined) {
    params.push(to)
    conditions.push(`date <= $${params.length}`)
  }

  const { rows } = await db.query<ScheduleException>(
    `SELECT to_char(date, 'YYYY-MM-DD') AS date, is_off, start_time, end_time, reason
     FROM schedule_exceptions WHERE ${conditions.join(' AND ')} ORDER BY date`,
    params
  )
  return rows.map(row => ({
    ...row,
    start_time: row.start_time && stripSeconds(row.start_time),
    end_time: row.end_time && stripSeconds(row.end_time),
  }))
}

export async function addException(
  barberId: string,
  user: OwnerBarberPayload,
  data: AddExceptionInput
): Promise<void> {
  await inTransaction(async client => {
    await getBarber(barberId, user, client)
    await client.query(
      `INSERT INTO schedule_exceptions (barber_id, date, is_off, start_time, end_time, reason)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (barber_id, date) DO UPDATE SET
         is_off = EXCLUDED.is_off,
         start_time = EXCLUDED.start_time,
         end_time = EXCLUDED.end_time,
         reason = EXCLUDED.reason`,
      [barberId, data.date, data.is_off, data.start_time ?? null, data.end_time ?? null, data.reason ?? null]
    )
  })
}

export async function deleteException(
  barberId: string,
  date: string,
  user: OwnerBarberPayload
): Promise<void> {
  await inTransaction(async client => {
    await getBarber(barberId, user, client)
    await client.query(
      `DELETE FROM schedule_exceptions WHERE barber_id = $1 AND date = $2`,
      [barberId, date]
    )
  })
}

export async function availableStarts(
  barberId: string, serviceId: string, when: string | Temporal.Instant, timezone: string, transaction?: PoolClient
) {
  const source: Queryable = transaction ?? db
  const { rows: services } = await source.query<{ duration_minutes: number }>(
    `SELECT duration_minutes FROM barber_services
     WHERE id = $1 AND barber_id = $2 AND is_active = true ${transaction ? 'FOR SHARE' : ''}`,
    [serviceId, barberId]
  )
  if (!services.length) throw new AppError('SERVICE_NOT_FOUND', 404)
  const duration = services[0].duration_minutes
  if (!Number.isInteger(duration) || duration <= 0) throw new AppError('VALIDATION_ERROR', 422)

  const { day, date, weekday, from, until } = shopDay(when, timezone)
  const { rows: hours } = await source.query<{
    start_time: string | null; end_time: string | null; is_working: boolean
  }>(
    `SELECT start_time, end_time, NOT is_off AS is_working, 1 AS priority
     FROM schedule_exceptions WHERE barber_id = $1 AND date = $2
     UNION ALL
     SELECT start_time, end_time, is_working, 2 AS priority
     FROM weekly_schedule WHERE barber_id = $1 AND day_of_week = $3
     ORDER BY priority LIMIT 1`,
    [barberId, date, weekday]
  )
  const hoursToday = hours[0]
  if (!hoursToday?.is_working || !hoursToday.start_time || !hoursToday.end_time) {
    return { duration, starts: [] }
  }

  const { rows: busy } = await source.query<{ start_time: Date; end_time: Date }>(
    `SELECT start_time, end_time FROM appointments
     WHERE barber_id = $1 AND status <> 'cancelled'
       AND start_time < $3 AND end_time > $2`,
    [barberId, from, until]
  )
  const candidates = slotStarts(day, timezone, hoursToday.start_time, hoursToday.end_time, duration)
  const now = Date.now()
  const starts = candidates.filter(start => start > now && !busy.some(appt =>
    start < appt.end_time.getTime() && start + duration * 60_000 > appt.start_time.getTime()
  ))
  return { duration, starts }
}

export async function getAvailableSlots(
  barberId: string,
  date: string,
  serviceId: string
): Promise<string[]> {
  const { timezone } = await getBarber(barberId)
  const { starts } = await availableStarts(barberId, serviceId, date, timezone)
  return starts.map(start => new Date(start).toISOString())
}
