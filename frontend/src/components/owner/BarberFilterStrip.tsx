import { useState } from 'react'
import { Check, Users } from 'lucide-react'
import { useShopBarbers } from '@/hooks/useBarbers'
import { useStaffShop } from '@/components/layout/StaffLayout'
import { Loading, Retry } from '@/components/layout/StaffUI'
import { t } from '@/lib/i18n'
import type { ApiBarber } from '@/types'
import { toggleFilter } from './calendar'

export function useBarberFilter() {
  const shop = useStaffShop()
  const query = useShopBarbers(shop.id)
  // An empty selection means all, including historical bookings for inactive staff.
  const [selected, setSelected] = useState<string[]>([])
  const ids = selected.filter(id => query.data?.some(b => b.id === id))
  const filter = query.isError ? <Retry retry={query.refetch} /> : !query.data ? <Loading /> : (
    <BarberFilterStrip barbers={query.data} ids={ids} setIds={setSelected} />
  )
  return { ids, filter }
}

function BarberFilterStrip({ barbers, ids, setIds }: {
  barbers: ApiBarber[]
  ids: string[]
  setIds: (ids: string[]) => void
}) {
  if (barbers.length < 2) return null
  const style = 'inline-flex min-h-11 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:border-blue-600 aria-pressed:border-blue-600 aria-pressed:bg-blue-50 aria-pressed:text-blue-700'
  return (
    <div className="mb-5 flex flex-wrap gap-2" role="group" aria-label={t('Filter by barber', 'Filtra per barbiere')}>
      <button className={style} aria-pressed={!ids.length} onClick={() => setIds([])}>
        <Users size={16} aria-hidden />{t('All', 'Tutti')}
      </button>
      {barbers.map(barber => (
        <button key={barber.id} className={style} aria-pressed={ids.includes(barber.id)}
          onClick={() => setIds(toggleFilter(ids, barber.id, barbers.length))}>
          {ids.includes(barber.id) && <Check size={16} aria-hidden />}
          {barber.name}{!barber.is_active && t(' (inactive)', ' (inattivo)')}
        </button>
      ))}
    </div>
  )
}
