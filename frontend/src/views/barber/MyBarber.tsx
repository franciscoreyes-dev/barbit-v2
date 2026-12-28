import type { ReactNode } from 'react'
import { useAuth } from '@/hooks/useAuth'
import { useShopBarbers } from '@/hooks/useBarbers'
import { useStaffShop } from '@/components/layout/StaffLayout'
import { Loading, PageTitle, Retry } from '@/components/layout/StaffUI'
import { t } from '@/lib/i18n'
import type { ApiBarber } from '@/types'

export function MyBarber({ title, children }: { title: string; children: (barber: ApiBarber) => ReactNode }) {
  const shop = useStaffShop()
  const { user } = useAuth()
  const barbers = useShopBarbers(shop.id)
  const me = barbers.data?.find(b => b.user_id === user?.userId && b.is_active)
  return (
    <div className="mx-auto max-w-5xl">
      <PageTitle title={title} detail={`${me?.name ?? shop.name} · ${shop.timezone}`} />
      {barbers.isLoading ? <Loading /> : me ? <div key={me.id}>{children(me)}</div> : (
        <Retry retry={barbers.refetch} message={barbers.isError ? undefined : t(
          'No active barber profile found. Contact the shop owner.',
          'Profilo barbiere non attivo. Contatta il titolare.'
        )} />
      )}
    </div>
  )
}
