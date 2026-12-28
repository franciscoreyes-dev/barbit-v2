import { FastifyInstance } from 'fastify'
import { z } from 'zod'
import {
  createAppointment,
  getCustomerAppointments,
  cancelAppointment,
  getBarberAppointments,
  getShopAppointments,
  updateAppointmentStatus,
} from '../services/appointment'
import { requireAuth, requireOwner } from '../lib/require-auth'
import { requireCustomer } from '../lib/require-customer'
import { appointmentTime, shopDate } from '../lib/time'

const id = z.string().uuid()
const createSchema = z.object({
  barberId: z.string().uuid(),
  serviceId: z.string().uuid(),
  startTime: appointmentTime,
})

const updateStatusSchema = z.object({
  status: z.enum(['completed', 'no_show']),
})

export async function appointmentRoutes(app: FastifyInstance) {
  app.post('/appointments', { preHandler: requireCustomer }, async (req, reply) => {
    const parsed = createSchema.safeParse(req.body)
    if (!parsed.success) return reply.code(422).send({ code: 'VALIDATION_ERROR' })
    const result = await createAppointment(parsed.data, req.customer!)
    return reply.code(201).send(result)
  })

  app.get('/appointments/mine', { preHandler: requireCustomer }, async (req, reply) => {
    return reply.send(await getCustomerAppointments(req.customer!))
  })

  app.delete<{ Params: { id: string } }>('/appointments/:id', { preHandler: requireCustomer }, async (req, reply) => {
    if (!id.safeParse(req.params.id).success) return reply.code(422).send({ code: 'VALIDATION_ERROR' })
    await cancelAppointment(req.params.id, req.customer!)
    return reply.code(204).send()
  })

  app.get<{ Params: { id: string }; Querystring: { date?: string } }>(
    '/barbers/:id/appointments',
    { preHandler: requireAuth },
    async (req, reply) => {
      const date = shopDate.safeParse(req.query.date)
      if (!id.safeParse(req.params.id).success || !date.success) {
        return reply.code(422).send({ code: 'VALIDATION_ERROR' })
      }
      return reply.send(await getBarberAppointments(req.params.id, date.data, req.user!))
    }
  )

  app.get<{ Params: { id: string }; Querystring: { date?: string } }>(
    '/shops/:id/appointments',
    { preHandler: requireOwner },
    async (req, reply) => {
      const date = shopDate.safeParse(req.query.date)
      if (!id.safeParse(req.params.id).success || !date.success) {
        return reply.code(422).send({ code: 'VALIDATION_ERROR' })
      }
      return reply.send(await getShopAppointments(req.params.id, date.data, req.user!))
    }
  )

  app.patch<{ Params: { id: string } }>(
    '/appointments/:id/status',
    { preHandler: requireAuth },
    async (req, reply) => {
      const parsed = updateStatusSchema.safeParse(req.body)
      if (!id.safeParse(req.params.id).success || !parsed.success) {
        return reply.code(422).send({ code: 'VALIDATION_ERROR' })
      }
      await updateAppointmentStatus(req.params.id, parsed.data.status, req.user!)
      return reply.code(204).send()
    }
  )
}
