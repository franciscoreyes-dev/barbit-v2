import bcrypt from 'bcrypt'
import { shopSlug } from '../lib/shop-slug'
import { resolveShopTimezone } from '../lib/shop-location'
import { db } from '../db/pool'
import { AppError } from '../lib/errors'
import { signToken } from '../lib/jwt'

export interface RegisterInput {
  email: string
  password: string
  shopName: string
  shopCity: string
  shopAddress: string
  ownerName: string
}

export async function registerOwner(data: RegisterInput) {
  const { email, password, shopName, shopCity, shopAddress, ownerName } = data

  const existing = await db.query('SELECT id FROM users WHERE email = $1', [email])
  if (existing.rows.length > 0) throw new AppError('EMAIL_TAKEN', 409)

  const slug = shopSlug(shopName)

  const slugExists = await db.query('SELECT id FROM shops WHERE slug = $1', [slug])
  if (slugExists.rows.length > 0) throw new AppError('SLUG_TAKEN', 409)

  const timezone = await resolveShopTimezone(shopAddress, shopCity)
  const passwordHash = await bcrypt.hash(password, 12)

  const client = await db.connect()
  try {
    await client.query('BEGIN')

    const shopRes = await client.query(
      `INSERT INTO shops (name, slug, city, address, timezone) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [shopName, slug, shopCity, shopAddress, timezone]
    )
    const shop = shopRes.rows[0]

    const userRes = await client.query(
      `INSERT INTO users (email, password_hash, role, shop_id, is_active)
       VALUES ($1, $2, 'owner', $3, true) RETURNING id, role, shop_id`,
      [email, passwordHash, shop.id]
    )
    const user = userRes.rows[0]

    await client.query(
      `INSERT INTO barbers (user_id, shop_id, name) VALUES ($1, $2, $3)`,
      [user.id, shop.id, ownerName]
    )

    await client.query('COMMIT')

    const token = signToken({ userId: user.id, role: user.role, shopId: user.shop_id })
    return { token }
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}

export async function login(email: string, password: string) {
  const res = await db.query(
    `SELECT u.id, u.email, u.password_hash, u.role, u.shop_id,
       u.is_active AND (u.role = 'owner' OR EXISTS (
         SELECT 1 FROM barbers b WHERE b.user_id = u.id AND b.shop_id = u.shop_id AND b.is_active
       )) AS is_active
     FROM users u WHERE u.email = $1`,
    [email]
  )
  const user = res.rows[0]
  if (!user) throw new AppError('INVALID_CREDENTIALS', 401)

  if (!user.is_active) throw new AppError('ACCOUNT_INACTIVE', 403)

  const valid = await bcrypt.compare(password, user.password_hash)
  if (!valid) throw new AppError('INVALID_CREDENTIALS', 401)

  const token = signToken({ userId: user.id, role: user.role, shopId: user.shop_id })
  return { token }
}
