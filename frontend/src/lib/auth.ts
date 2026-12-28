import type { User } from '@/types'
import { isDemo } from './demo'

export function staffToken() {
  return isDemo ? sessionStorage.getItem('staff') : localStorage.getItem('barbit_token')
}

export function saveStaff(token: string) {
  if (isDemo) sessionStorage.setItem('staff', token)
  else localStorage.setItem('barbit_token', token)
}

export function decodeJwt(token: string): Record<string, unknown> | null {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    return JSON.parse(atob(payload.padEnd(Math.ceil(payload.length / 4) * 4, '=')))
  } catch {
    return null
  }
}

export function getStoredUser(): User | null {
  const payload = decodeJwt(staffToken() ?? '')
  if (!payload || !payload.userId || !payload.shopId || !['owner','barber'].includes(String(payload.role))) return null
  if (!(Number(payload.exp) > Date.now() / 1000)) {
    logout()
    return null
  }
  return payload as unknown as User
}

export function logout() {
  if (isDemo) sessionStorage.removeItem('staff')
  else localStorage.removeItem('barbit_token')
}
