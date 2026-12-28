import { AsyncLocalStorage } from 'node:async_hooks'
import { AppError } from '../lib/errors'

export interface DemoScope {
  schema: string
  expiresAt: number
}

export const demoScope = new AsyncLocalStorage<DemoScope>()
export const schemaPattern = /^demo_[a-f0-9]{40}_([0-9]{13})$/

export function currentDemo() {
  const scope = demoScope.getStore()
  if (!scope && process.env.DEMO_MODE !== 'true') return
  if (!scope || scope.expiresAt <= Date.now() || !schemaPattern.test(scope.schema)) {
    throw new AppError('DEMO_EXPIRED', 401)
  }
  return scope
}

export function demoDatabase() {
  let url: URL | undefined
  try {
    url = new URL(process.env.DATABASE_URL ?? '')
  } catch {
    // Never echo a URL containing database credentials.
  }
  if (process.env.DEMO_MODE !== 'true' || !url || !/^postgres(ql)?:$/.test(url.protocol)
    || !/^\/barbit_demo(_[a-z0-9]+)*$/.test(url.pathname)
    || url.searchParams.has('database') || url.searchParams.has('dbname')) {
    throw new Error('Demo requires DEMO_MODE=true and a dedicated barbit_demo database')
  }
  return url.pathname.slice(1)
}
