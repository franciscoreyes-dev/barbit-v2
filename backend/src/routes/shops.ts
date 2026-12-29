import { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { shopDate } from '../lib/time'
import { searchShops, getShopBySlug, updateShop, getShopById, getShopStats } from '../services/shop'
import { requireAuth, requireOwner } from '../lib/require-auth'
import { OwnerBarberPayload } from '../lib/jwt'

const statsQuery = z.object({
  from: shopDate,
  to: shopDate,
  barberIds: z.string().transform(value => value.split(',')).pipe(z.array(z.string().uuid()).min(1)).optional(),
}).refine(({ from, to }) => from <= to)

const updateShopSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  address: z.string().min(1).optional(),
  city: z.string().min(1).max(100).optional(),
  phone: z.string().min(1).max(20).optional(),
  email: z.string().email().max(255).optional(),
  timezone: z.string().max(50).refine(zone => {
    try {
      new Intl.DateTimeFormat('en', { timeZone: zone })
      return zone === 'UTC' || zone.includes('/')
    } catch { return false }
  }).optional(),
})

export async function shopRoutes(app: FastifyInstance) {
  app.get('/shops/mine', { preHandler: requireAuth }, async (req, reply) => {
    const user = req.user as OwnerBarberPayload
    const shop = await getShopById(user.shopId)
    reply.send(shop)
  })

  app.get('/shops/search', async (req, reply) => {
    const { q, city } = req.query as { q?: string; city?: string }
    const results = await searchShops(q, city)
    return reply.send(results)
  })

  app.get<{ Params: { slug: string } }>('/shops/:slug', async (req, reply) => {
    const result = await getShopBySlug(req.params.slug)
    return reply.send(result)
  })

  app.get<{ Params: { id: string }; Querystring: { from?: string; to?: string; barberIds?: string } }>(
    '/shops/:id/stats',
    { preHandler: requireOwner },
    async (req, reply) => {
      const query = statsQuery.safeParse(req.query)
      if (!query.success || !z.string().uuid().safeParse(req.params.id).success) {
        return reply.code(422).send({ code: 'VALIDATION_ERROR' })
      }
      const { from, to, barberIds: barberIdList } = query.data
      const stats = await getShopStats(req.params.id, from, to, req.user!, barberIdList)
      return reply.send(stats)
    }
  )

  app.patch<{ Params: { id: string } }>('/shops/:id', { preHandler: requireOwner }, async (req, reply) => {
    const parsed = updateShopSchema.safeParse(req.body)
    if (!parsed.success) {
      return reply.code(422).send({ code: 'VALIDATION_ERROR', errors: parsed.error.flatten() })
    }
    await updateShop(req.params.id, req.user!, parsed.data)
    return reply.code(204).send()
  })
}
