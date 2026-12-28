import { FastifyRequest, FastifyReply } from 'fastify'
import { db } from '../db/pool'
import { verifyToken, OwnerBarberPayload } from './jwt'

declare module 'fastify' {
  interface FastifyRequest {
    user?: OwnerBarberPayload
  }
}

export async function requireAuth(request: FastifyRequest, reply: FastifyReply) {
  const auth = request.headers.authorization
  if (!auth?.startsWith('Bearer ')) {
    reply.code(401).send({ code: 'UNAUTHORIZED' })
    return
  }
  let payload
  try {
    payload = verifyToken(auth.slice(7))
  } catch {
    reply.code(401).send({ code: 'UNAUTHORIZED' })
    return
  }
  if (!('userId' in payload)) {
    reply.code(401).send({ code: 'UNAUTHORIZED' })
    return
  }

  // Owners manage staff even if they are no longer bookable themselves.
  const { rows } = await db.query(
    `SELECT 1 FROM users u
     WHERE u.id = $1 AND u.shop_id = $2 AND u.role = $3 AND u.is_active
       AND (u.role = 'owner' OR EXISTS (
         SELECT 1 FROM barbers b
         WHERE b.user_id = u.id AND b.shop_id = u.shop_id AND b.is_active
       ))`,
    [payload.userId, payload.shopId, payload.role]
  )
  if (!rows.length) {
    reply.code(401).send({ code: 'UNAUTHORIZED' })
    return
  }
  request.user = payload
}

export async function requireOwner(request: FastifyRequest, reply: FastifyReply) {
  await requireAuth(request, reply)
  if (reply.sent) return
  if (request.user?.role !== 'owner') {
    reply.code(403).send({ code: 'FORBIDDEN' })
  }
}
