import type { ApiBarber, ApiBarberService } from '@/types'

export type Selection = { barberId?: string; offer?: string; serviceId?: string }

// IDs are barber-specific. A different price or duration is a different offer.
export function offerKey(service: ApiBarberService) {
  return JSON.stringify([service.name, service.duration_minutes, service.price == null ? null : Number(service.price)])
}

export function shopMenu(barbers: ApiBarber[]) {
  return [...new Map(barbers.flatMap(b => b.services.map(s => [offerKey(s), s] as const))).values()]
}

export function resolveSelection(barbers: ApiBarber[], selection: Selection) {
  const barber = barbers.find(b => b.id === selection.barberId)
  const services = barber?.services ?? shopMenu(barbers)
  const matches = services.filter(s => offerKey(s) === selection.offer)
  const service = matches.find(s => s.id === selection.serviceId) ?? matches[0]
  return { barber, services, service }
}

export function readSelection(key: string): Selection {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) ?? '{}')
    return {
      barberId: typeof saved.barberId === 'string' ? saved.barberId : undefined,
      offer: typeof saved.offer === 'string' ? saved.offer : undefined,
      serviceId: typeof saved.serviceId === 'string' ? saved.serviceId : undefined,
    }
  } catch {
    return {}
  }
}
