import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { inboxKey } from './useInbox'
import api from '@/lib/api'
import { decodeJwt } from '@/lib/auth'
import type { ApiAppointment, ApiBarberAppointment, ApiShopAppointment } from '@/types'

const customerAuth = (token: string | null) => ({ headers: { Authorization: 'Bearer ' + token } })
export const mineKey = (token: string | null) => ['appointments', 'mine', decodeJwt(token ?? '')?.customerId]

export function useMyAppointments(customerToken: string | null) {
  return useQuery({
    queryKey: mineKey(customerToken),
    queryFn: () => api.get<ApiAppointment[]>('/appointments/mine', customerAuth(customerToken)).then(r => r.data),
    enabled: !!customerToken,
  })
}

export function useBarberAppointments(barberId: string, date: string) {
  return useQuery({
    queryKey: ['barbers', barberId, 'appointments', date],
    queryFn: () => api.get<ApiBarberAppointment[]>(`/barbers/${barberId}/appointments`, { params: { date } }).then(r => r.data),
    enabled: !!barberId && !!date,
  })
}

export function useShopAppointments(shopId: string, date: string) {
  return useQuery({
    queryKey: ['shops', shopId, 'appointments', date],
    queryFn: () => api.get<ApiShopAppointment[]>(`/shops/${shopId}/appointments`, { params: { date } }).then(r => r.data),
    enabled: !!shopId && !!date,
  })
}

function useRefreshBookings() {
  const qc = useQueryClient()
  return () => Promise.all(['appointments', 'barbers', 'shops'].map(key =>
    qc.invalidateQueries({ queryKey: [key] })))
}

export function useCreateAppointment(customerToken: string | null) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: { barberId: string; serviceId: string; startTime: string }) =>
      api.post<{ id: string; start_time: string; end_time: string }>('/appointments', data, customerAuth(customerToken)).then(r => r.data),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: inboxKey }) },
    onSettled: useRefreshBookings(),
  })
}

export function useCancelAppointment(customerToken: string | null) {
  return useMutation({
    mutationFn: (id: string) => api.delete(`/appointments/${id}`, customerAuth(customerToken)).then(r => r.data),
    onSettled: useRefreshBookings(),
  })
}

export function useUpdateAppointmentStatus() {
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'completed' | 'no_show' }) =>
      api.patch(`/appointments/${id}/status`, { status }).then(r => r.data),
    onSettled: useRefreshBookings(),
  })
}
