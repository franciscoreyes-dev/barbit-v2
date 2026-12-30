import 'dotenv/config'
import { registerDemo } from './demo'
import Fastify from 'fastify'
import rateLimit from '@fastify/rate-limit'
import cors from '@fastify/cors'
import { authRoutes } from './routes/auth'
import { inviteRoutes } from './routes/invite'
import { shopRoutes } from './routes/shops'
import { barberRoutes } from './routes/barbers'
import { serviceRoutes } from './routes/services'
import { availabilityRoutes } from './routes/availability'
import { appointmentRoutes } from './routes/appointments'
import { AppError } from './lib/errors'
import { startReminderJob } from './jobs/reminders'

export function buildApp() {
  const app = Fastify({ logger: false })

  app.register(cors, {
    origin: process.env.FRONTEND_URL || 'http://localhost:5173',
    credentials: true,
    methods: ['GET', 'HEAD', 'POST', 'PATCH', 'PUT', 'DELETE'],
  })

  app.setErrorHandler<import('fastify').FastifyError>((error, _req, reply) => {
    if (error instanceof AppError) {
      if (error.code === 'DEMO_BUSY') reply.header('Retry-After', '60')
      reply.code(error.statusCode).send({ code: error.code })
    } else {
      console.error('Request failed', error.code ?? error.name)
      if (error.statusCode && error.statusCode >= 400 && error.statusCode < 500) {
        return reply.code(error.statusCode).send({ code: 'INVALID_REQUEST' })
      }
      reply.code(500).send({ code: 'INTERNAL_SERVER_ERROR' })
    }
  })

  app.get('/health', async () => ({ status: 'ok' }))
  app.register(rateLimit, {
    timeWindow: '1 minute',
    keyGenerator: req => req.ip + ':' + req.routeOptions.url +
      (req.routeOptions.url === '/demo/session' && req.headers['x-demo-session'] !== undefined ? ':switch' : ''),
    max: req => {
      const url = req.routeOptions.url
      if (url === '/demo/reset') return 6
      if (url === '/demo/session') return req.headers['x-demo-session'] === undefined ? 20 : 60
      if (url?.startsWith('/auth/') || url === '/barbers/invite') return 15
      return 240
    },
    errorResponseBuilder: () => new AppError('RATE_LIMITED', 429),
  })
  app.register(async routes => {
    if (process.env.DEMO_MODE === 'true') registerDemo(routes)
    routes.register(authRoutes, { prefix: '/auth' })
    routes.register(inviteRoutes)
    routes.register(shopRoutes)
    routes.register(barberRoutes)
    routes.register(serviceRoutes)
    routes.register(availabilityRoutes)
    routes.register(appointmentRoutes)
  })

  return app
}

if (require.main === module) {
  const app = buildApp()
  const PORT = Number(process.env.PORT) || 3000
  app.listen({ port: PORT, host: process.env.HOST ?? '127.0.0.1' }, (err) => {
    if (err) {
      app.log.error(err)
      process.exit(1)
    }
    if (process.env.DEMO_MODE !== 'true' && process.env.NODE_ENV !== 'test') startReminderJob()
  })
}
