import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { db } from './db/pool'
import { currentDemo, demoDatabase, demoScope } from './demo/context'
import { cleanupSessions, createSession, lookupSession } from './demo/sessions'
import { AppError } from './lib/errors'
import { signToken } from './lib/jwt'

const roleSchema = z.enum(['customer', 'barber', 'owner'])
const sessionBody = z.object({ role: roleSchema, shopId: z.uuid().optional(), barberId: z.uuid().optional() })

async function sessionInfo(sessionId: string, role: z.infer<typeof roleSchema>, shopId?: string, barberId?: string) {
  const { rows } = await db.query(`
    SELECT s.id AS "shopId", s.slug, s.timezone, b.id AS "barberId", c.name, c.phone,
           c.id AS customer_id, b.user_id AS barber_id, o.id AS owner_id,
           b.is_active AND u.is_active AS barber_active
    FROM shops s JOIN users o ON o.shop_id = s.id AND o.role = 'owner'
    JOIN users u ON u.shop_id = s.id AND u.role = 'barber'
    JOIN barbers b ON b.user_id = u.id AND b.shop_id = s.id
    JOIN customers c ON c.shop_id = s.id AND c.phone LIKE '+390000%'
    WHERE CASE WHEN $1::uuid IS NULL THEN o.email = 'owner@officina.example' ELSE s.id = $1 END
    ORDER BY (b.id = $2::uuid) DESC, (u.email LIKE 'barber@%.example') DESC, c.phone
    LIMIT 1
  `, [shopId, barberId])
  if (!rows.length && shopId) throw new AppError('SHOP_NOT_FOUND', 404)
  if (!rows.length) throw new AppError('DEMO_EXPIRED', 401)
  const { customer_id, barber_id, owner_id, barber_active, ...info } = rows[0]
  if (role === 'barber' && !barber_active) throw new AppError('DEMO_BARBER_INACTIVE', 409)
  const token = role === 'customer'
    ? signToken({ customerId: customer_id, shopId: info.shopId })
    : signToken({ userId: role === 'owner' ? owner_id : barber_id, role, shopId: info.shopId })
  return { sessionId, role, token, ...info, expiresAt: new Date(currentDemo()!.expiresAt).toISOString() }
}

export function registerDemo(app: FastifyInstance) {
  demoDatabase()
  app.addHook('preHandler', (request, reply, done) => {
    const url = request.routeOptions.url
    if (url === '/health' || request.method === 'OPTIONS') return done()
    reply.header('Cache-Control', 'no-store')
    const id = request.headers['x-demo-session']
    if (url === '/demo/session' && id === undefined) return done()
    lookupSession(id).then(scope => demoScope.run(scope, done), done)
  })

  for (const url of ['/demo/session', '/demo/reset']) {
    app.post(url, async (request) => {
      const body = sessionBody.safeParse(request.body)
      if (!body.success) throw new AppError('VALIDATION_ERROR', 422)
      const id = request.headers['x-demo-session']
      if (url === '/demo/session' && typeof id === 'string') return sessionInfo(id, body.data.role, body.data.shopId, body.data.barberId)
      const { sessionId, scope } = await createSession(url === '/demo/reset' ? currentDemo() : undefined)
      return demoScope.run(scope, () => sessionInfo(sessionId, body.data.role))
    })
  }

  app.get('/demo/inbox', async () => {
    const { rows } = await db.query('SELECT item FROM demo_inbox ORDER BY id DESC')
    return rows.map(row => row.item)
  })

  const timer = setInterval(() => {
    cleanupSessions().catch(() => app.log.error('Demo cleanup failed'))
  }, 60_000)
  timer.unref()
  app.addHook('onClose', async () => clearInterval(timer))
}
