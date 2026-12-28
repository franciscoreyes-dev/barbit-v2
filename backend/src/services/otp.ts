import { createHash, randomInt } from 'crypto'
import { sendOtpMessage } from './notifications'
import { db } from '../db/pool'
import { AppError } from '../lib/errors'
import { signToken, CustomerPayload } from '../lib/jwt'

function generateCode(): string {
  return randomInt(100000, 1000000).toString()
}

function hashCode(code: string): string {
  return createHash('sha256').update(code).digest('hex')
}

export async function sendOtp(phone: string, shopId: string): Promise<void> {
  const code = generateCode()
  const codeHash = hashCode(code)
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000)

  await db.query(
    `UPDATE otp_codes SET used_at = now()
     WHERE phone = $1 AND shop_id = $2 AND used_at IS NULL AND expires_at > now()`,
    [phone, shopId]
  )

  const inserted = await db.query(
    `INSERT INTO otp_codes (phone, code, expires_at, shop_id)
     SELECT $1, $2, $3, id FROM shops WHERE id = $4`,
    [phone, codeHash, expiresAt, shopId]
  )
  if (!inserted.rowCount) throw new AppError('SHOP_NOT_FOUND', 404)
  await sendOtpMessage(phone, code)
}

export async function verifyOtp(phone: string, code: string, shopId: string, name?: string): Promise<{ token: string }> {
  const codeHash = hashCode(code)

  const res = await db.query(
    `SELECT id, expires_at FROM otp_codes
     WHERE phone = $1 AND code = $2 AND shop_id = $3 AND used_at IS NULL
     ORDER BY created_at DESC LIMIT 1`,
    [phone, codeHash, shopId]
  )

  const otp = res.rows[0]
  if (!otp) throw new AppError('OTP_INVALID', 400)
  if (new Date(otp.expires_at) < new Date()) throw new AppError('OTP_EXPIRED', 400)

  const client = await db.connect()
  try {
    await client.query('BEGIN')
    const claimed = await client.query(
      'UPDATE otp_codes SET used_at = now() WHERE id = $1 AND used_at IS NULL AND expires_at > now()',
      [otp.id]
    )
    if (!claimed.rowCount) throw new AppError('OTP_INVALID', 400)
    const customerRes = await client.query(
      `INSERT INTO customers (phone, name, shop_id) VALUES ($1, $2, $3)
       ON CONFLICT (phone, shop_id) DO UPDATE SET name = COALESCE(EXCLUDED.name, customers.name)
       RETURNING id, shop_id`,
      [phone, name ?? null, shopId]
    )
    await client.query('COMMIT')

    const customer = customerRes.rows[0]
    const payload: CustomerPayload = { customerId: customer.id, shopId: customer.shop_id }
    const token = signToken(payload, '7d')
    return { token }
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}
