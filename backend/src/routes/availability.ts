import { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { getSchedule, upsertSchedule, getExceptions, addException, deleteException, getAvailableSlots } from '../services/availability'
import { requireAuth } from '../lib/require-auth'
import { shopDate, wallTime } from '../lib/time'

const id = z.string().uuid()
const scheduleDaySchema = z.object({
  day_of_week: z.number().int().min(0).max(6),
  start_time: wallTime,
  end_time: wallTime,
  is_working: z.boolean(),
}).refine(day => day.start_time < day.end_time)

const upsertScheduleSchema = z.object({
  days: z.array(scheduleDaySchema).length(7).refine(days => new Set(days.map(d => d.day_of_week)).size === 7),
})

const addExceptionSchema = z.object({
  date: shopDate,
  is_off: z.boolean(),
  start_time: wallTime.nullish(),
  end_time: wallTime.nullish(),
  reason: z.string().max(255).nullish(),
}).refine(({ is_off, start_time, end_time }) => is_off
  ? start_time == null && end_time == null
  : start_time != null && end_time != null && start_time < end_time
)

const dateRange = z.object({
  from: shopDate.optional(),
  to: shopDate.optional(),
}).refine(({ from, to }) => !from || !to || from <= to)

const slotQuery = z.object({ date: shopDate, serviceId: id })

export async function availabilityRoutes(app: FastifyInstance) {
  app.get<{ Params: { id: string } }>('/barbers/:id/schedule', async (req, reply) => {
    if (!id.safeParse(req.params.id).success) return reply.code(422).send({ code: 'VALIDATION_ERROR' })
    return reply.send(await getSchedule(req.params.id))
  })

  app.put<{ Params: { id: string } }>('/barbers/:id/schedule', { preHandler: requireAuth }, async (req, reply) => {
    const parsed = upsertScheduleSchema.safeParse(req.body)
    if (!id.safeParse(req.params.id).success || !parsed.success) return reply.code(422).send({ code: 'VALIDATION_ERROR' })
    await upsertSchedule(req.params.id, req.user!, parsed.data.days)
    return reply.code(204).send()
  })

  app.get<{ Params: { id: string }; Querystring: { from?: string; to?: string } }>('/barbers/:id/exceptions', { preHandler: requireAuth }, async (req, reply) => {
    const range = dateRange.safeParse(req.query)
    if (!id.safeParse(req.params.id).success || !range.success) return reply.code(422).send({ code: 'VALIDATION_ERROR' })
    return reply.send(await getExceptions(req.params.id, req.user!, range.data.from, range.data.to))
  })

  app.post<{ Params: { id: string } }>('/barbers/:id/exceptions', { preHandler: requireAuth }, async (req, reply) => {
    const parsed = addExceptionSchema.safeParse(req.body)
    if (!id.safeParse(req.params.id).success || !parsed.success) return reply.code(422).send({ code: 'VALIDATION_ERROR' })
    await addException(req.params.id, req.user!, parsed.data)
    return reply.code(201).send()
  })

  app.delete<{ Params: { id: string; date: string } }>('/barbers/:id/exceptions/:date', { preHandler: requireAuth }, async (req, reply) => {
    if (!id.safeParse(req.params.id).success || !shopDate.safeParse(req.params.date).success) {
      return reply.code(422).send({ code: 'VALIDATION_ERROR' })
    }
    await deleteException(req.params.id, req.params.date, req.user!)
    return reply.code(204).send()
  })

  app.get<{ Params: { id: string }; Querystring: { date?: string; serviceId?: string } }>(
    '/barbers/:id/slots',
    async (req, reply) => {
      const query = slotQuery.safeParse(req.query)
      if (!id.safeParse(req.params.id).success || !query.success) {
        return reply.code(422).send({ code: 'VALIDATION_ERROR' })
      }
      return reply.send(await getAvailableSlots(req.params.id, query.data.date, query.data.serviceId))
    }
  )
}
