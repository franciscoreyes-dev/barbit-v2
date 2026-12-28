export type Role = 'customer' | 'barber' | 'owner'
export interface DemoSession {
  sessionId: string
  role: Role
  token: string
  shopId: string
  slug: string
  barberId: string
  phone: string
  name: string
  timezone: string
  expiresAt: string
}
export interface InboxItem {
  kind: 'otp' | 'invite' | 'confirmation' | 'reminder'
  body: string
  code?: string
  token?: string
}
export const isDemo = import.meta.env.VITE_DEMO_MODE === 'true'
export function getDemo(): DemoSession | null {
  return isDemo ? JSON.parse(sessionStorage.getItem('demo') || 'null') : null
}
export function customerToken() {
  return sessionStorage.getItem('customer')
}
export function saveCustomer(token: string) {
  sessionStorage.setItem('customer', token)
}
export function selectedDay(day?: string) {
  if (day) sessionStorage.setItem('selectedDay', day)
  return sessionStorage.getItem('selectedDay')
}
