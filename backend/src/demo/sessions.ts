import { createHash, randomBytes } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { connectDemo } from '../db/pool'
import { AppError } from '../lib/errors'
import { DemoScope, schemaPattern } from './context'
import { seedDemo } from './seed'

const lifetime = 2 * 60 * 60 * 1000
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
  const sessionId = randomBytes(32).toString('base64url')
  const expiresAt = Date.now() + lifetime
  const schema = prefix(sessionId) + expiresAt
  migrations ??= readdirSync(dir).filter(file => file.endsWith('.sql')).sort()
    .map(file => readFileSync(join(dir, file), 'utf8'))

  const client = await connectDemo()
  try {
    await client.query('BEGIN')
    // Serialize the first btree_gist install when two visitors arrive on a fresh DB.
    await client.query(`SELECT pg_advisory_xact_lock(43672601)
      WHERE NOT EXISTS (SELECT FROM pg_extension WHERE extname = 'btree_gist')`)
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
  const client = await connectDemo()
  try {
    const { rows } = await client.query(
      'SELECT nspname FROM pg_catalog.pg_namespace WHERE nspname ~ $1',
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
