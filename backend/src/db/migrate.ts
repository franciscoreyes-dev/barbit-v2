import 'dotenv/config'
import fs from 'node:fs'
import path from 'node:path'
import { Client } from 'pg'
import { demoDatabase } from '../demo/context'
import { resolveShopTimezone } from '../lib/shop-location'

async function resolveExistingShops(client: Client) {
  const { rows } = await client.query<{ id: string; address: string | null; city: string | null }>(
    'SELECT id, address, city FROM shops'
  )
  const resolved = []
  for (const shop of rows) {
    try {
      resolved.push({ ...shop, zone: await resolveShopTimezone(shop.address, shop.city) })
    } catch (error) {
      console.error('Could not resolve location for shop', shop.id)
      throw error
    }
  }
  return resolved
}

// Maintenance runs outside HTTP request scope. Never borrow a visitor connection.
async function migrate() {
  const demo = process.env.DEMO_MODE === 'true' ? demoDatabase() : undefined
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required')
  const client = new Client({ connectionString: process.env.DATABASE_URL })
  await client.connect()
  try {
    if (demo && (await client.query('SELECT current_database() AS name')).rows[0].name !== demo) {
      throw new Error('Demo database mismatch')
    }
    await client.query("SET search_path TO public")
    await client.query('SELECT pg_advisory_lock(43672601)')
    await client.query(`CREATE TABLE IF NOT EXISTS _migrations (
      filename VARCHAR(255) PRIMARY KEY,
      ran_at TIMESTAMPTZ DEFAULT now()
    )`)
    const dir = path.join(__dirname, 'migrations')
    const files = fs.readdirSync(dir).filter(f => f.endsWith('.sql')).sort()
    if (!files.length) throw new Error('Missing migration files')
    for (const file of files) {
      const applied = await client.query('SELECT 1 FROM _migrations WHERE filename = $1', [file])
      if (applied.rowCount) continue
      // Resolve before taking locks. Apply all zones and the constraint together.
      const shops = file === '017_shop_timezone.sql' ? await resolveExistingShops(client) : undefined
      await client.query('BEGIN')
      try {
        if (shops) {
          await client.query('LOCK TABLE shops IN SHARE ROW EXCLUSIVE MODE')
          const count = await client.query('SELECT count(*)::int AS total FROM shops')
          if (count.rows[0].total !== shops.length) throw new Error('Shop list changed during migration')
          for (const { id, zone, address, city } of shops) {
            const result = await client.query(
              `UPDATE shops SET timezone = $1 WHERE id = $2
                AND address IS NOT DISTINCT FROM $3 AND city IS NOT DISTINCT FROM $4`,
              [zone, id, address, city]
            )
            if (!result.rowCount) throw new Error('Location changed during migration')
          }
        }
        await client.query(fs.readFileSync(path.join(dir, file), 'utf8'))
        await client.query('INSERT INTO _migrations (filename) VALUES ($1)', [file])
        await client.query('COMMIT')
        console.log('Applied', file)
      } catch (error) {
        await client.query('ROLLBACK')
        console.error('Migration failed', file)
        throw error
      }
    }
    console.log('Migrations complete')
  } finally {
    await client.end()
  }
}

migrate().catch(error => {
  console.error(error.code ?? 'Configuration or connection error', error.constraint ?? '')
  process.exitCode = 1
})
