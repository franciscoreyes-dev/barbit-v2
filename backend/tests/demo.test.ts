import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Fastify, { type FastifyInstance } from 'fastify'
import { db } from '../src/db/pool'
import { registerDemo } from '../src/demo'
import { cleanupSessions } from '../src/demo/sessions'
import { AppError } from '../src/lib/errors'
import { requireAuth } from '../src/lib/require-auth'
import { requireCustomer } from '../src/lib/require-customer'
import { barberRoutes } from '../src/routes/barbers'
import { sendConfirmation, sendInvitation, sendOtpMessage, sendReminder } from '../src/services/notifications'
import { startReminderJob } from '../src/jobs/reminders'

const { connect, twilio, resend } = vi.hoisted(() => ({ connect: vi.fn(), twilio: vi.fn(), resend: vi.fn() }))
vi.mock('pg', () => ({ Pool: class { connect = connect; on = vi.fn() } }))
vi.mock('twilio', () => ({ default: twilio }))
vi.mock('resend', () => ({ Resend: resend }))

const inboxes = new Map<string, unknown[]>()
const inactive = new Set<string>()
const release = vi.fn()
let database = 'barbit_demo_test'

function mockClient() {
  let schema = 'public'
  return {
    release,
    async query(sql: string, values: string[] = []) {
      if (sql.includes('pg_catalog.set_config')) {
        schema = values[0]
        return { rows: [{ db: database }] }
      }
      if (sql.includes('pg_namespace')) {
        const names = [...inboxes.keys()].filter(name => new RegExp(values[0]).test(name))
        if (sql.includes('count(*)')) return { rows: [{ used: names.length }] }
        return { rows: names.map(nspname => ({ nspname })) }
      }
      if (sql.startsWith('CREATE SCHEMA')) inboxes.set(sql.split('"')[1], [])
      if (sql.startsWith('DROP SCHEMA')) inboxes.delete(sql.split('"')[1])
      if (sql.startsWith('SET LOCAL search_path')) schema = sql.split('"')[1]
      if (sql.includes('SELECT 1 FROM users u')) {
        const [user, shop, role] = values
        const allowed = shop === schema && user === role && (role === 'owner' || !inactive.has(schema))
        return { rows: allowed ? [{}] : [] }
      }
      if (sql.includes('FROM barbers WHERE id = $1')) {
        return { rows: [{ id: 'chair', user_id: 'barber', shop_id: schema, is_active: !inactive.has(schema) }] }
      }
      if (sql.startsWith('UPDATE barbers SET is_active = $1') && values[0] === false) inactive.add(schema)
      if (sql.startsWith('UPDATE barbers SET is_active = $1') && values[0]) inactive.delete(schema)
      if (sql.includes('AS "shopId"')) {
        return { rows: [{
          shopId: schema, barberId: 'chair', slug: 'officina-barber', timezone: 'Europe/Rome',
          name: 'Matteo Villa', phone: '+390000000001', customer_id: 'customer',
          owner_id: 'owner', barber_id: 'barber', barber_active: !inactive.has(schema),
        }] }
      }
      if (sql.startsWith('INSERT INTO demo_inbox')) inboxes.get(schema)!.unshift(values[0])
      if (sql.startsWith('SELECT item')) return { rows: inboxes.get(schema)!.map(item => ({ item })) }
      if (sql === 'SELECT current_schema()') return { rows: [{ schema }] }
      return { rows: [] }
    },
  }
}

function buildApp() {
  const app = Fastify()
  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof AppError) reply.code(err.statusCode).send({ code: err.code })
    else reply.code(500).send({ code: 'INTERNAL_SERVER_ERROR' })
  })
  app.get('/health', async () => ({ status: 'ok' }))
  registerDemo(app)
  app.register(barberRoutes)
  app.register(async routes => {
    routes.get('/staff', { preHandler: requireAuth }, async request => request.user)
    routes.get('/customer', { preHandler: requireCustomer }, async request => request.customer)
    routes.post('/messages', async () => {
      const client = await db.connect()
      let schema: string
      try {
        await client.query('BEGIN')
        const { rows } = await client.query('SELECT current_schema()')
        await client.query('COMMIT')
        schema = rows[0].schema
      } finally {
        client.release()
      }
      await sendOtpMessage('phone', '123456')
      await sendInvitation('mail', 'Officina Barber', 'invite')
      const start = new Date('2026-01-01T12:00Z')
      await sendConfirmation('phone', start, 'Europe/Rome')
      await sendReminder('phone', start, 'Europe/Rome', 'Andrea', 'Classic Cut')
      return { schema }
    })
  })
  return app
}

let app: FastifyInstance
const headers = (id: string, token?: string) => ({
  'x-demo-session': id, ...(token && { authorization: 'Bearer ' + token }),
})
async function session(role: string, id?: string, url = '/demo/session') {
  const response = await app.inject({ method: 'POST', url, headers: id ? headers(id) : {}, payload: { role } })
  expect(response.statusCode).toBe(200)
  return response.json()
}
const inbox = (id: string) => app.inject({ method: 'GET', url: '/demo/inbox', headers: headers(id) })

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv('DATABASE_URL', 'postgres://localhost/barbit_demo_test')
  vi.stubEnv('DEMO_MODE', 'true')
  vi.stubEnv('NOTIFICATION_TRANSPORT', 'live')
  database = 'barbit_demo_test'
  connect.mockImplementation(mockClient)
  inboxes.clear()
  inactive.clear()
  app = buildApp()
})
afterEach(async () => {
  await app.close()
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

describe('demo isolation', () => {
  it('requires explicit mode, a dedicated URL, runtime DB match and request scope', async () => {
    await expect(db.query('SELECT 1')).rejects.toThrow('DEMO_EXPIRED')
    await expect(db.connect()).rejects.toThrow('DEMO_EXPIRED')
    expect(connect).not.toHaveBeenCalled()
    database = 'barbit'
    await expect(cleanupSessions()).rejects.toThrow('Wrong demo database')
    expect(release).toHaveBeenCalledWith(true)
    vi.stubEnv('DATABASE_URL', 'postgres://localhost/barbit_demo?database=barbit')
    expect(buildApp).toThrow('dedicated')
    vi.stubEnv('DATABASE_URL', 'postgres://localhost/barbit_demoevil')
    expect(buildApp).toThrow('dedicated')
    vi.stubEnv('DATABASE_URL', 'postgres://localhost/barbit_demo')
    vi.stubEnv('DEMO_MODE', '1')
    expect(buildApp).toThrow('DEMO_MODE=true')
  })

  it('requires a valid visitor header except on health and initial session creation', async () => {
    expect((await app.inject('/health')).statusCode).toBe(200)
    expect((await app.inject('/demo/inbox')).json()).toEqual({ code: 'DEMO_EXPIRED' })
    expect((await inbox('public')).statusCode).toBe(401)
    const result = await app.inject({ method: 'POST', url: '/demo/session', payload: { role: 'admin' } })
    expect(result.statusCode).toBe(422)
    expect(connect).not.toHaveBeenCalled()
  })

  it('switches roles, rejects foreign JWTs and rotates only one session on reset', async () => {
    const [a, b] = await Promise.all([session('owner'), session('owner')])
    expect(a.sessionId).toMatch(/^[\w-]{43}$/)
    expect(a.shopId).not.toEqual(b.shopId)
    const barber = await session('barber', a.sessionId)
    const customer = await session('customer', a.sessionId)
    expect(customer.sessionId).toEqual(a.sessionId)
    const staff = (id: string, token: string) => app.inject({ method: 'GET', url: '/staff', headers: headers(id, token) })
    expect((await staff(a.sessionId, a.token)).json()).toMatchObject({ role: 'owner' })
    expect((await staff(a.sessionId, barber.token)).json()).toMatchObject({ role: 'barber' })
    const me = await app.inject({ method: 'GET', url: '/customer', headers: headers(a.sessionId, customer.token) })
    expect(me.json()).toMatchObject({ customerId: 'customer' })
    expect((await staff(b.sessionId, a.token)).statusCode).toBe(401)
    const fresh = await session('owner', a.sessionId, '/demo/reset')
    expect(fresh.sessionId).not.toEqual(a.sessionId)
    expect((await inbox(a.sessionId)).json()).toEqual({ code: 'DEMO_EXPIRED' })
    expect((await staff(fresh.sessionId, a.token)).statusCode).toBe(401)
    expect((await staff(b.sessionId, b.token)).statusCode).toBe(200)
  })

  it('rejects a deactivated barber bearer and lets the owner restore the profile', async () => {
    const barber = await session('barber')
    const owner = await session('owner', barber.sessionId)
    const url = '/barbers/' + barber.barberId
    const staff = () => app.inject({ method: 'GET', url: '/staff', headers: headers(barber.sessionId, barber.token) })
    const disabled = await app.inject({ method: 'PATCH', url, payload: { is_active: false }, headers: headers(owner.sessionId, owner.token) })
    expect(disabled.statusCode).toBe(204)
    expect((await staff()).statusCode).toBe(401)
    const blocked = await app.inject({
      method: 'POST', url: '/demo/session', headers: headers(owner.sessionId), payload: { role: 'barber' },
    })
    expect(blocked.statusCode).toBe(409)
    expect(blocked.json()).toEqual({ code: 'DEMO_BARBER_INACTIVE' })
    expect((await session('customer', owner.sessionId)).role).toBe('customer')
    const returningOwner = await session('owner', barber.sessionId)
    const restored = await app.inject({
      method: 'PATCH', url, headers: headers(owner.sessionId, returningOwner.token), payload: { is_active: true },
    })
    expect(restored.statusCode).toBe(204)
    expect((await staff()).statusCode).toBe(200)
    expect((await session('barber', owner.sessionId)).role).toBe('barber')
  })

  it('allows a visitor with an inactive barber to reset into a fresh barber session', async () => {
    const owner = await session('owner')
    inactive.add(owner.shopId)
    const fresh = await session('barber', owner.sessionId, '/demo/reset')
    expect(fresh.sessionId).not.toBe(owner.sessionId)
    expect(fresh.role).toBe('barber')
  })

  it('isolates concurrent transactions and all four notification kinds, newest first', async () => {
    const [a, b, empty] = await Promise.all([session('customer'), session('barber'), session('owner')])
    await Promise.all([a, b].map(async visitor => {
      const res = await app.inject({ method: 'POST', url: '/messages', headers: headers(visitor.sessionId) })
      expect(res.json().schema).toBe(visitor.shopId)
      expect((await inbox(visitor.sessionId)).json()).toEqual([
        { kind: 'reminder', body: expect.stringContaining('13:00') },
        { kind: 'confirmation', body: expect.stringContaining('13:00') },
        { kind: 'invite', token: 'invite', body: expect.stringContaining('/invite/invite') },
        { kind: 'otp', code: '123456', body: expect.stringContaining('123456') },
      ])
    }))
    expect((await inbox(empty.sessionId)).json()).toEqual([])
    expect(twilio).not.toHaveBeenCalled()
    expect(resend).not.toHaveBeenCalled()
    expect(release.mock.calls.length).toBe(connect.mock.calls.length)
  })

  it('expires immediately and safely removes only expired demo schemas', async () => {
    const a = await session('owner')
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse(a.expiresAt))
    expect((await inbox(a.sessionId)).statusCode).toBe(401)
    const b = await session('customer')
    inboxes.set('public', [])
    await cleanupSessions()
    expect([...inboxes.keys()]).toEqual([b.shopId, 'public'])
  })

  it('overwrites the search path on every checkout of a reused connection', async () => {
    connect.mockReturnValue(mockClient())
    const a = await session('customer')
    const b = await session('customer')
    const sent = await app.inject({ method: 'POST', url: '/messages', headers: headers(a.sessionId) })
    expect(sent.json().schema).toBe(a.shopId)
    expect((await inbox(b.sessionId)).json()).toEqual([])
    expect((await inbox(a.sessionId)).json()).toHaveLength(4)
  })

  it('starts no reminder worker in demo and never delivers live in tests', async () => {
    const interval = vi.spyOn(globalThis, 'setInterval')
    startReminderJob()
    expect(interval).not.toHaveBeenCalled()
    vi.stubEnv('DEMO_MODE', 'false')
    await sendOtpMessage('phone', 'code')
    await sendInvitation('email', 'shop', 'token')
    expect(twilio).not.toHaveBeenCalled()
    expect(resend).not.toHaveBeenCalled()
  })
})
