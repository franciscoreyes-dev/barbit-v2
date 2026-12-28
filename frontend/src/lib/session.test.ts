import { expect, test, vi } from 'vitest'
import { AxiosError, type InternalAxiosRequestConfig } from 'axios'
import api from './api'
import { decodeJwt, getStoredUser, saveStaff, staffToken } from './auth'
import { shopDay, shopTime } from './i18n'
import { mineKey } from '../hooks/useAppointments'

const storage = new Map<string,string>()
const memory = {
  setItem: (key:string, value:string) => storage.set(key,value),
  getItem: (key:string) => storage.get(key),
  removeItem: (key:string) => storage.delete(key),
}
vi.stubGlobal('localStorage',memory)
vi.stubGlobal('sessionStorage',memory)
function token(payload: object) {
  return 'test.' + btoa(JSON.stringify(payload)).replace(/=+$/, '') + '.test'
}
test('decodes all legal padding lengths and drops expired staff', () => {
  for (const role of ['barber', 'owner', 'x']) expect(decodeJwt(token({role}))).toEqual({role})
  saveStaff(token({role:'barber',shopId:'s',userId:'b',exp:1}))
  expect(getStoredUser()).toBeNull()
  expect(staffToken()).toBeUndefined()
})
test('keeps customer and staff headers independent, including OTP errors', async () => {
  saveStaff('staff')
  const seen: unknown[] = []
  const adapter = async (config:InternalAxiosRequestConfig) => {
    seen.push(config.headers.get('Authorization'))
    const response = { status: 401, data: {}, statusText: '', headers: {}, config }
    throw new AxiosError('test', '401', config, undefined, response)
  }
  await expect(api.get('/appointments/mine',{adapter, headers:{Authorization:'Bearer customer'}})).rejects.toThrow('test')
  await expect(api.post('/auth/otp/verify', {}, {adapter})).rejects.toThrow('test')
  expect(seen).toEqual(['Bearer customer',undefined])
  expect(staffToken()).toBe('staff')
})
test('uses customer id, never raw bearer tokens in cache keys', () => {
  expect(mineKey(token({customerId:'one'}))).toEqual(['appointments','mine','one'])
  expect(mineKey(token({customerId:'two'}))).not.toEqual(mineKey(token({customerId:'one'})))
})
test('formats shop time at midnight independently of the browser zone', () => {
  const instant = new Date('2027-06-01T22:15:00Z')
  expect(shopDay('Europe/Rome',instant)).toBe('2027-06-02')
  expect(shopTime(instant.toISOString(),'Europe/Rome')).toBe('00:15')
  expect(shopDay('America/Chicago',instant)).toBe('2027-06-01')
})
