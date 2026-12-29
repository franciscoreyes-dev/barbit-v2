import { shopSlug } from '../lib/shop-slug'
import { resolveShopTimezone } from '../lib/shop-location'
import { db } from '../db/pool'
import { AppError } from '../lib/errors'
import { OwnerBarberPayload } from '../lib/jwt'

export interface ShopSearchResult {
  id: string
  name: string
  slug: string
  city: string | null
  address: string | null
}

interface ServiceSummary {
  icon: string | null
  id: string
  name: string
  duration_minutes: number
  price: string | null
}

export interface ShopProfile extends ShopSearchResult {
  phone: string | null
  email: string | null
  timezone: string

}

export interface UpdateShopInput {
  name?: string
  address?: string
  city?: string
  phone?: string
  email?: string
}

export async function searchShops(q?: string, city?: string): Promise<ShopSearchResult[]> {
  const conditions: string[] = []
  const params: string[] = []

  if (q) {
    params.push(`%${q}%`)
    conditions.push(`name ILIKE $${params.length}`)
  }

  if (city) {
    params.push(`%${city}%`)
    conditions.push(`city ILIKE $${params.length}`)
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' OR ')}` : ''
  const sql = `SELECT id, name, slug, city, address FROM shops ${whereClause} ORDER BY name LIMIT 50`

  const res = await db.query(sql, params)
  return res.rows as ShopSearchResult[]
}

export async function getShopBySlug(slug: string): Promise<{ shop: ShopProfile; barbers: Array<{id: string; name: string; services: ServiceSummary[]}> }> {
  const shopRes = await db.query(
    `SELECT id, name, slug, city, address, phone, email, timezone FROM shops WHERE slug = $1`,
    [slug]
  )

  const shop = shopRes.rows[0]
  if (!shop) throw new AppError('SHOP_NOT_FOUND', 404)

  const barbersRes = await db.query(
    `SELECT id, user_id, name, avatar_url, is_active FROM barbers WHERE shop_id = $1 AND is_active = true ORDER BY created_at, name`,
    [shop.id]
  )

  const barbers = await Promise.all(
    (barbersRes.rows as Array<{ id: string; user_id: string; name: string; avatar_url: string | null }>).map(async (barber) => {
      const servicesRes = await db.query(
        `SELECT id, name, duration_minutes, price, icon, is_active FROM barber_services WHERE barber_id = $1 AND is_active = true`,
        [barber.id]
      )
      return { ...barber, services: servicesRes.rows as ServiceSummary[] }
    })
  )

  return { shop, barbers }
}

export async function getShopById(shopId: string): Promise<Record<string, unknown>> {
  const { rows } = await db.query(
    'SELECT id, name, slug, address, city, phone, email, timezone FROM shops WHERE id = $1',
    [shopId]
  )
  if (!rows[0]) throw new AppError('SHOP_NOT_FOUND', 404)
  return rows[0]
}

export async function updateShop(shopId: string, user: OwnerBarberPayload, data: UpdateShopInput): Promise<void> {
  if (user.shopId !== shopId) throw new AppError('FORBIDDEN', 403)

  const fields = (['name', 'address', 'city', 'phone', 'email'] as const).filter(key => data[key] !== undefined)
  if (fields.length === 0) return

  let slug: string | undefined
  if (data.name !== undefined) {
    slug = shopSlug(data.name)
    const conflictRes = await db.query(
      `SELECT id FROM shops WHERE slug = $1 AND id != $2`,
      [slug, shopId]
    )
    if (conflictRes.rows.length > 0) throw new AppError('SLUG_TAKEN', 409)
  }

  const setClauses: string[] = []
  const params: unknown[] = []

  for (const field of fields) {
    params.push(data[field])
    setClauses.push(`${field} = $${params.length}`)
  }

  if (slug !== undefined) {
    params.push(slug)
    setClauses.push(`slug = $${params.length}`)
  }

  let guard = ''
  if (data.address !== undefined || data.city !== undefined) {
    const { rows } = await db.query<{ address: string | null; city: string | null }>(
      'SELECT address, city FROM shops WHERE id = $1', [shopId]
    )
    const previous = rows[0]
    if (!previous) throw new AppError('SHOP_NOT_FOUND', 404)
    const address = data.address ?? previous.address
    const city = data.city ?? previous.city
    if (!address) throw new AppError('ADDRESS_UNRESOLVED', 422)
    params.push(await resolveShopTimezone(address, city))
    setClauses.push(`timezone = $${params.length}`)

    // A concurrent edit must not pair this lookup with a different address.
    params.push(previous.address, previous.city)
    guard = ` AND address IS NOT DISTINCT FROM $${params.length - 1} AND city IS NOT DISTINCT FROM $${params.length}`
  }
  params.push(shopId)
  const sql = `UPDATE shops SET ${setClauses.join(', ')} WHERE id = $${params.length}${guard}`
  const result = await db.query(sql, params)
  if (!result.rowCount && guard) throw new AppError('ADDRESS_CHANGED', 409)
}

export interface ShopStats {
  totalConfirmed: number
  totalCancelled: number
  totalCompleted: number
  totalNoShow: number
  revenue: number
  expectedRevenue: number
  noShowRate: number
  avgBookingsPerBarber: number
  mostRequestedService: { name: string; count: number } | null
  busiestBarber: { name: string; count: number } | null
  appointmentsPerDay: Array<{ date: string; count: number }>
  busiestHours: Array<{ hour: number; count: number }>
  serviceBreakdown: Array<{ name: string; count: number; revenue: number }>
  barberBreakdown: Array<{ name: string; count: number; revenue: number }>
}

export async function getShopStats(
  shopId: string,
  from: string,
  to: string,
  user: OwnerBarberPayload,
  barberIds?: string[]
): Promise<ShopStats> {
  if (user.shopId !== shopId) throw new AppError('FORBIDDEN', 403)


  // A single statement gives every breakdown the same snapshot, even during checkout.
  const result = await db.query(`
    WITH team AS (
      SELECT id, name, is_active FROM barbers WHERE shop_id = $1
        AND ($4::uuid[] IS NULL OR id = ANY($4))
    ), bookings AS (
      SELECT a.status, a.service_name, a.barber_id, b.name AS barber,
        a.start_time AT TIME ZONE s.timezone AS local_time,
        CASE WHEN status = 'completed' THEN a.service_price END AS earned,
        CASE WHEN status = 'confirmed' THEN a.service_price END AS forecast
      FROM appointments a JOIN team b ON a.barber_id = b.id JOIN shops s ON a.shop_id = s.id
      WHERE s.id = $1
        AND a.start_time >= ($2::date::timestamp AT TIME ZONE s.timezone)
        AND a.start_time < (($3::date + 1)::timestamp AT TIME ZONE s.timezone)
    ), visits AS (
      SELECT * FROM bookings WHERE status <> 'cancelled'
    ), services AS (
      SELECT service_name AS name, count(*) AS count, coalesce(sum(earned),0) AS revenue
      FROM visits GROUP BY service_name
    ), staff AS (
      SELECT barber_id, barber AS name, count(*) AS count, coalesce(sum(earned),0) AS revenue
      FROM visits GROUP BY barber_id, barber
    ), days AS (
      SELECT to_char(local_time,'YYYY-MM-DD') AS date, count(*) AS count FROM visits GROUP BY 1
    ), hours AS (
      SELECT extract(hour FROM local_time)::int AS hour, count(*) AS count FROM visits GROUP BY 1
    )
    SELECT count(*) FILTER (WHERE status='confirmed')::int AS "totalConfirmed",
      count(*) FILTER (WHERE status='completed')::int AS "totalCompleted",
      count(*) FILTER (WHERE status='no_show')::int AS "totalNoShow",
      count(*) FILTER (WHERE status='cancelled')::int AS "totalCancelled",
      coalesce(sum(earned),0) AS revenue, coalesce(sum(forecast),0) AS forecast,
      (SELECT count(*) FROM team WHERE is_active OR id IN (SELECT barber_id FROM visits)) AS team_size,
      (SELECT json_agg(services ORDER BY count DESC,name) FROM services) AS services,
      (SELECT json_agg(staff ORDER BY count DESC,name,barber_id) FROM staff) AS staff,
      (SELECT json_agg(days ORDER BY date) FROM days) AS days,
      (SELECT json_agg(hours ORDER BY hour) FROM hours) AS hours
    FROM bookings
  `, [shopId, from, to, barberIds?.length ? barberIds : null])
  const row = result.rows[0]
  const { totalConfirmed, totalCompleted, totalNoShow, totalCancelled } = row
  const outcomes = totalCompleted + totalNoShow
  const first = (items: ShopStats['serviceBreakdown'] | null) =>
    items?.length ? { name: items[0].name, count: items[0].count } : null
  return {
    totalConfirmed, totalCompleted, totalNoShow, totalCancelled,
    revenue: Number(row.revenue), expectedRevenue: Number(row.forecast),
    noShowRate: outcomes ? Math.round(totalNoShow * 100 / outcomes) : 0,
    avgBookingsPerBarber: Math.round(10 * (totalConfirmed + outcomes) / (Number(row.team_size) || 1)) / 10,
    mostRequestedService: first(row.services), busiestBarber: first(row.staff),
    appointmentsPerDay: row.days ?? [], busiestHours: row.hours ?? [],
    serviceBreakdown: row.services ?? [], barberBreakdown: row.staff ?? [],
  }
}
