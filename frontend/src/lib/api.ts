import axios from 'axios'
import { getDemo, isDemo } from './demo'
import { staffToken, logout } from './auth'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? 'http://localhost:3000',
  timeout: 15000,
})

api.interceptors.request.use(config => {
  const session = getDemo()
  if (session) config.headers.set('X-Demo-Session', session.sessionId)
  const token = staffToken()
  if (token && !config.headers.has('Authorization') &&
      !/^\/(auth|demo|invite)\//.test(config.url ?? '')) {
    config.headers.set('Authorization', 'Bearer ' + token)
  }
  return config
})

api.interceptors.response.use(undefined, error => {
  if (error.response?.status === 401) {
    const headers = error.config?.headers
    const expired = error.response.data?.code === 'DEMO_EXPIRED'
    if (isDemo && expired && getDemo() && getDemo()?.sessionId === headers?.get('X-Demo-Session')) {
      for (const key of ['demo','customer','staff','selectedDay']) sessionStorage.removeItem(key)
      window.location.replace('/?expired=1')
    } else if (!isDemo && staffToken() && headers?.get('Authorization') === 'Bearer ' + staffToken()) {
      logout()
      window.location.replace('/auth/login')
    }
  }
  return Promise.reject(error)
})
export default api
