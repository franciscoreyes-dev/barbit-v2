import { createHash, randomBytes } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { connectDemo } from '../db/pool'
import { AppError } from '../lib/errors'
import { DemoScope, schemaPattern } from './context'
import { seedDemo } from './seed'

const lifetime = 45 * 60 * 1000
let pending = 0
let cleaning = false

function capacity() {
  const value = Number(process.env.DEMO_MAX_SESSIONS ?? 32)
  if (!Number.isInteger(value) || value < 1 || value > 200) throw new Error('Invalid DEMO_MAX_SESSIONS')
  return value
}
const dir = join(__dirname, '../db/migrations')
let migrations: string[] | undefined

function prefix(id: string) {
  return 'demo_' + createHash('sha256').update(id).digest('hex').slice(0, 40) + '_'
}

export async function lookupSession(id: unknown): Promise<DemoScope> {
  if (typeof id !== 'string' || !/^[\w-]{43}$/.test(id)) throw new AppError('DEMO_EXPIRED', 401)
  const client = await connectDemo()
  try {
    const { rows } = await client.query(
      'SELECT nspname FROM pg_catalog.pg_namespace WHERE nspname ~ $1',
      ['^' + prefix(id) + '[0-9]{13}$']
    )
    const schema = rows[0]?.nspname
    const expiresAt = Number(schemaPattern.exec(schema)?.[1])
    if (!(expiresAt > Date.now())) throw new AppError('DEMO_EXPIRED', 401)
    return { schema, expiresAt }
  } finally {
    client.release()
  }
}

export async function createSession(previous?: DemoScope) {
  if (pending >= 3) throw new AppError('DEMO_BUSY', 503)
  pending++
  try {
    return await provision(previous)
  } finally {
    pending--
  }
}

async function provision(previous?: DemoScope) {
  const sessionId = randomBytes(32).toString('base64url')
  const expiresAt = Date.now() + lifetime
  const schema = prefix(sessionId) + expiresAt
  migrations ??= readdirSync(dir).filter(file => file.endsWith('.sql')).sort()
    .map(file => readFileSync(join(dir, file), 'utf8'))

  const client = await connectDemo()
  try {
    await client.query('BEGIN')
    // Serialize admission across replicas, including extension installation and reset.
    await client.query("SET LOCAL lock_timeout = '3s'")
    await client.query('SELECT pg_advisory_xact_lock(43672601)')
    if (!previous) {
      const result = await client.query(
        'SELECT count(*)::int AS used FROM pg_catalog.pg_namespace WHERE nspname ~ $1',
        [schemaPattern.source])
      if (result.rows[0].used >= capacity()) throw new AppError('DEMO_BUSY', 503)
    }
    if (previous) {
      if (!schemaPattern.test(previous.schema)) throw new AppError('DEMO_EXPIRED', 401)
      await client.query(`DROP SCHEMA "${previous.schema}" CASCADE`)
    }
    await client.query(`CREATE SCHEMA "${schema}"`)
    await client.query(`SET LOCAL search_path TO "${schema}"`)
    for (const sql of migrations) await client.query(sql)
    await seedDemo(client)
    await client.query('COMMIT')
    return { sessionId, scope: { schema, expiresAt } }
  } catch (error) {
    await client.query('ROLLBACK')
    if ((error as { code?: string }).code === '55P03') throw new AppError('DEMO_BUSY', 503)
    if (previous && (error as { code?: string }).code === '3F000') {
      throw new AppError('DEMO_EXPIRED', 401)
    }
    throw error
  } finally {
    client.release()
  }
}

// The schema name carries only a digest and deadline. Cleanup also covers
// expired sessions left by a previous process, without a shared visitor table.
export async function cleanupSessions() {
  if (cleaning) return
  cleaning = true
  try {
    await dropExpired()
  } finally {
    cleaning = false
  }
}

async function dropExpired() {
  const client = await connectDemo()
  try {
    const { rows } = await client.query(
      'SELECT nspname FROM pg_catalog.pg_namespace WHERE nspname ~ $1 ORDER BY right(nspname, 13) LIMIT 4',
      [schemaPattern.source]
    )
    for (const { nspname } of rows) {
      const match = schemaPattern.exec(nspname)
      if (match && Number(match[1]) <= Date.now()) {
        await client.query(`DROP SCHEMA IF EXISTS "${nspname}" CASCADE`)
      }
    }
  } finally {
    client.release()
  }
}
