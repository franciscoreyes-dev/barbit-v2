import { useQuery } from '@tanstack/react-query'
import api from '@/lib/api'
import type { InboxItem } from '@/lib/demo'

export const inboxKey = ['demo', 'inbox'] as const

export function useInbox(sessionId?: string) {
  return useQuery({
    queryKey: [...inboxKey, sessionId],
    queryFn: ({ signal }) => api.get<InboxItem[]>('/demo/inbox', { signal }).then(r => r.data),
    enabled: !!sessionId,
    staleTime: 0,
    refetchInterval: 15_000,
  })
}
