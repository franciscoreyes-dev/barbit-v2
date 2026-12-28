import { randomBytes } from 'node:crypto'
import jwt from 'jsonwebtoken'
import { currentDemo } from '../demo/context'

const SECRET = process.env.JWT_SECRET ?? 'dev-secret-change-in-production'
const DEMO_SECRET = process.env.JWT_SECRET || randomBytes(32)

export interface OwnerBarberPayload {
  userId: string
  role: 'owner' | 'barber'
  shopId: string
}

export interface CustomerPayload {
  customerId: string
  shopId: string
}

export type JwtPayload = OwnerBarberPayload | CustomerPayload

export function signToken(payload: OwnerBarberPayload, expiresIn?: string): string
export function signToken(payload: CustomerPayload, expiresIn?: string): string
export function signToken(payload: JwtPayload, expiresIn = '24h'): string {
  const scope = currentDemo()
  if (scope) {
    return jwt.sign({ ...payload, aud: scope.schema, exp: Math.floor(scope.expiresAt / 1000) }, DEMO_SECRET)
  }
  return jwt.sign(payload, SECRET, { expiresIn } as jwt.SignOptions)
}

export function verifyToken(token: string): JwtPayload {
  const scope = currentDemo()
  const payload = jwt.verify(token, scope ? DEMO_SECRET : SECRET, { algorithms: ['HS256'] })
  if (typeof payload === 'string' || payload.aud !== scope?.schema) {
    throw new Error('Invalid token audience')
  }
  return payload as JwtPayload
}
