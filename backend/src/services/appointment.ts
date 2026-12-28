import { Temporal } from '@js-temporal/polyfill'
import { appointmentTime, shopDay } from '../lib/time'
import { availableStarts, getBarber, inTransaction } from './availability'
import { sendConfirmation } from './notifications'
import { db } from '../db/pool'
import { AppError } from '../lib/errors'
import { OwnerBarberPayload, CustomerPayload } from '../lib/jwt'
import { authorizeBarberAccess } from '../lib/guard'

export interface CreateAppointmentInput {
  barberId: string
  serviceId: string
  startTime: string
}

export interface CustomerAppointmentItem {
  id: string
  start_time: string
  end_time: string
  status: string
  barber_name: string
  service_name: string
  price: string | null
  shop_name: string
  timezone: string
}

export interface BarberAppointmentItem {
  id: string
  start_time: string
  end_time: string
  status: string
  notes: string | null
  customer_name: string | null
  customer_phone: string
  service_name: string
  duration_minutes: number
  price: string | null
}

export interface ShopAppointmentItem extends BarberAppointmentItem {
  barber_id: string
  barber_name: string
}

function utcTimes<T extends { start_time: Date; end_time: Date }>(row: T) {
  const { start_time, end_time, ...fields } = row
  return { ...fields, start_time: start_time.toISOString(), end_time: end_time.toISOString() }
}

export async function createAppointment(
  data: CreateAppointmentInput,
  customer: CustomerPayload
): Promise<{ id: string; start_time: string; end_time: string }> {
  if (!appointmentTime.safeParse(data.startTime).success) throw new AppError('VALIDATION_ERROR', 422)
  const instant = Temporal.Instant.from(data.startTime)
  const start = new Date(instant.epochMilliseconds)
  const { barberId, serviceId } = data
  const { appointment, phone, timezone } = await inTransaction(async client => {
    const barber = await getBarber(barberId, undefined, client)
    if (customer.shopId !== barber.shop_id) throw new AppError('FORBIDDEN', 403)
    const { rows: customers } = await client.query<{ phone: string }>(
      'SELECT phone FROM customers WHERE id = $1 AND shop_id = $2 FOR SHARE',
      [customer.customerId, barber.shop_id]
    )
    if (!customers.length) throw new AppError('FORBIDDEN', 403)

    const { starts, duration } = await availableStarts(barberId, serviceId, instant, barber.timezone, client)
    if (start.getTime() <= Date.now()) throw new AppError('VALIDATION_ERROR', 422)
    if (!starts.includes(start.getTime())) throw new AppError('SLOT_TAKEN', 409)
    const end = new Date(start.getTime() + duration * 60_000)
    const { rows } = await client.query<{ id: string; start_time: Date; end_time: Date }>(
      `INSERT INTO appointments (shop_id, barber_id, customer_id, barber_service_id, start_time, end_time)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, start_time, end_time`,
      [barber.shop_id, barberId, customer.customerId, serviceId, start.toISOString(), end.toISOString()]
    )
    return { appointment: utcTimes(rows[0]), phone: customers[0].phone, timezone: barber.timezone }
  }).catch(error => {
    if (error?.code === '23P01') throw new AppError('SLOT_TAKEN', 409)
    throw error
  })

  try {
    await sendConfirmation(phone, start, timezone)
  } catch {
    // The booking is committed. A delivery failure must not prompt a second booking.
    console.warn('Appointment confirmation delivery failed', appointment.id)
  }
  return appointment
}

type AppointmentRow<T> = Omit<T, 'start_time' | 'end_time'> & { start_time: Date; end_time: Date }

export async function getCustomerAppointments(customer: CustomerPayload): Promise<CustomerAppointmentItem[]> {
  const { rows } = await db.query<AppointmentRow<CustomerAppointmentItem>>(
    `SELECT a.id, a.start_time, a.end_time, a.status, b.name AS barber_name,
            a.service_name, a.service_price AS price, s.name AS shop_name, s.timezone
     FROM appointments a
     JOIN barbers b ON b.id = a.barber_id AND b.shop_id = a.shop_id
     JOIN shops s ON s.id = a.shop_id
     WHERE a.customer_id = $1 AND a.shop_id = $2
     ORDER BY a.start_time`,
    [customer.customerId, customer.shopId]
  )
  return rows.map(utcTimes)
}

export async function cancelAppointment(appointmentId: string, customer: CustomerPayload): Promise<void> {
  await inTransaction(async client => {
    const { rows } = await client.query<{
      customer_id: string; shop_id: string; start_time: Date; status: string
    }>(
      `SELECT customer_id, shop_id, start_time, status FROM appointments WHERE id = $1 FOR UPDATE`,
      [appointmentId]
    )
    const appt = rows[0]
    if (!appt) throw new AppError('APPOINTMENT_NOT_FOUND', 404)
    if (appt.customer_id !== customer.customerId || appt.shop_id !== customer.shopId) {
      throw new AppError('FORBIDDEN', 403)
    }
    if (appt.status === 'cancelled') throw new AppError('APPOINTMENT_ALREADY_CANCELLED', 409)
    if (appt.status !== 'confirmed') throw new AppError('INVALID_STATUS_TRANSITION', 409)
    if (appt.start_time.getTime() - Date.now() < 12 * 60 * 60_000) {
      throw new AppError('CANCELLATION_TOO_LATE', 409)
    }
    await client.query(`UPDATE appointments SET status = 'cancelled' WHERE id = $1`, [appointmentId])
  })
}

const calendarFields = `a.id, a.start_time, a.end_time, a.status, a.notes,
  c.name AS customer_name, c.phone AS customer_phone,
  a.service_name, (EXTRACT(EPOCH FROM (a.end_time - a.start_time)) / 60)::int AS duration_minutes,
  a.service_price AS price`

export async function getBarberAppointments(
  barberId: string,
  date: string,
  user: OwnerBarberPayload
): Promise<BarberAppointmentItem[]> {
  const { timezone } = await getBarber(barberId, user)
  const { from, until } = shopDay(date, timezone)
  const { rows } = await db.query<AppointmentRow<BarberAppointmentItem>>(
    `SELECT ${calendarFields}
     FROM appointments a
     JOIN customers c ON c.id = a.customer_id AND c.shop_id = a.shop_id
     WHERE a.barber_id = $1 AND a.shop_id = $2
       AND a.start_time >= $3 AND a.start_time < $4 AND a.status <> 'cancelled'
     ORDER BY a.start_time`,
    [barberId, user.shopId, from, until]
  )
  return rows.map(utcTimes)
}

export async function getShopAppointments(
  shopId: string,
  date: string,
  user: OwnerBarberPayload
): Promise<ShopAppointmentItem[]> {
  if (user.shopId !== shopId || user.role !== 'owner') throw new AppError('FORBIDDEN', 403)
  const shop = await db.query('SELECT timezone FROM shops WHERE id = $1', [shopId])
  if (!shop.rows.length) throw new AppError('SHOP_NOT_FOUND', 404)
  const { from, until } = shopDay(date, shop.rows[0].timezone)
  const { rows } = await db.query<AppointmentRow<ShopAppointmentItem>>(
    `SELECT ${calendarFields}, b.id AS barber_id, b.name AS barber_name
     FROM appointments a
     JOIN barbers b ON b.id = a.barber_id AND b.shop_id = a.shop_id
     JOIN customers c ON c.id = a.customer_id AND c.shop_id = a.shop_id
     WHERE a.shop_id = $1 AND a.start_time >= $2 AND a.start_time < $3 AND a.status <> 'cancelled'
     ORDER BY b.name, a.start_time`,
    [shopId, from, until]
  )
  return rows.map(utcTimes)
}

export async function updateAppointmentStatus(
  appointmentId: string,
  status: 'completed' | 'no_show',
  user: OwnerBarberPayload
): Promise<void> {
  await inTransaction(async client => {
    const { rows } = await client.query<{
      status: string; end_time: Date; user_id: string; shop_id: string
    }>(
      `SELECT a.status, a.end_time, b.user_id, b.shop_id
       FROM appointments a JOIN barbers b ON b.id = a.barber_id AND b.shop_id = a.shop_id
       WHERE a.id = $1 FOR UPDATE OF a FOR SHARE OF b`,
      [appointmentId]
    )
    const appt = rows[0]
    if (!appt) throw new AppError('APPOINTMENT_NOT_FOUND', 404)
    if (appt.shop_id !== user.shopId) throw new AppError('FORBIDDEN', 403)
    authorizeBarberAccess(appt, user)
    if (appt.status !== 'confirmed' || appt.end_time.getTime() > Date.now()) {
      throw new AppError('INVALID_STATUS_TRANSITION', 409)
    }
    await client.query('UPDATE appointments SET status = $1 WHERE id = $2', [status, appointmentId])
  })
}
