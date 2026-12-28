import { Pool, QueryResultRow } from 'pg'
import { currentDemo, demoDatabase, schemaPattern } from '../demo/context'

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
})

pool.on('error', () => {
  console.error('Unexpected pg pool error')
})

// Each checkout (including maintenance) replaces the entire path before any
// application SQL. A missing or dropped visitor schema cannot resolve to public.
export async function connectDemo(schema = 'pg_catalog') {
  const database = demoDatabase()
  if (schema !== 'pg_catalog' && !schemaPattern.test(schema)) throw new Error('Invalid demo schema')
  const client = await pool.connect()
  try {
    const { rows } = await client.query(
      "SELECT pg_catalog.current_database() AS db, pg_catalog.set_config('search_path', $1, false)",
      [schema]
    )
    if (rows[0].db !== database) throw new Error('Wrong demo database')
    return client
  } catch (error) {
    client.release(true)
    throw error
  }
}

export const db = {
  async connect() {
    const scope = currentDemo()
    return scope ? connectDemo(scope.schema) : pool.connect()
  },
  async query<T extends QueryResultRow = any>(sql: string, values?: unknown[]) {
    const scope = currentDemo()
    if (!scope) return pool.query<T>(sql, values)
    const client = await connectDemo(scope.schema)
    try {
      return await client.query<T>(sql, values)
    } finally {
      client.release()
    }
  },
  end: () => pool.end(),
}
