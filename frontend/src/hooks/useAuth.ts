import { useState, useEffect, useCallback } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { saveStaff, getStoredUser, logout as logoutUtil } from '@/lib/auth'
import type { User } from '@/types'

export function useAuth() {
  const client = useQueryClient()
  const [user, setUser] = useState<User | null>(() => getStoredUser())

  useEffect(() => {
    function handleStorage(e: StorageEvent) {
      if (e.key === 'barbit_token') {
        client.clear()
        setUser(getStoredUser())
      }
    }
    window.addEventListener('storage', handleStorage)
    return () => window.removeEventListener('storage', handleStorage)
  }, [client])

  const login = useCallback((token: string) => {
    client.clear()
    saveStaff(token)
    setUser(getStoredUser())
  }, [client])

  const logout = useCallback(() => {
    client.clear()
    logoutUtil()
    setUser(null)
  }, [client])

  return {
    user,
    isOwner: user?.role === 'owner',
    isBarber: user?.role === 'barber',
    login,
    logout,
  }
}
