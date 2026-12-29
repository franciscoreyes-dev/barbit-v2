import { CalendarDays } from 'lucide-react'
import { useShopAppointments } from '@/hooks/useAppointments'
import { useStaffShop } from '@/components/layout/StaffLayout'
import { Loading, Retry } from '@/components/layout/StaffUI'
import { t } from '@/lib/i18n'
import type { ApiBarberAppointment } from '@/types'
import { AppointmentCard } from './AppointmentCard'
import { dateLabel } from './DateControls'

export function AppointmentList({ appointments, compact, refresh }: {
  appointments: ApiBarberAppointment[]
  compact?: boolean
  refresh: () => void
}) {
  const active = appointments.filter(a => a.status !== 'cancelled')
    .sort((a, b) => Date.parse(a.start_time) - Date.parse(b.start_time))
  if (!active.length) return compact ?
    <p className="py-4 text-center text-xs text-slate-600">{t('No bookings', 'Nessuna prenotazione')}</p> : (
      <div className="rounded-2xl border border-slate-200 bg-white py-12 text-center text-slate-600">
        <CalendarDays size={26} className="mx-auto mb-3 text-blue-600" aria-hidden />
        <p>{t('No appointments for this day.', 'Nessun appuntamento per questo giorno.')}</p>
      </div>
    )
  return (
    <div className="space-y-2">
      {active.map(appt => <AppointmentCard key={appt.id} appt={appt} compact={compact} refresh={refresh} />)}
    </div>
  )
}

interface DayProps {
  date: string
  ids: string[]
  selected?: boolean
  openDay?: () => void
}

export function DayColumn({ date, ids, selected, openDay }: DayProps) {
  const { id } = useStaffShop()
  const query = useShopAppointments(id, date)
  const appointments = query.data?.filter(a => !ids.length || ids.includes(a.barber_id)) ?? []
  return (
    <section className={openDay ? `min-w-0 rounded-2xl p-1.5 ${selected ? 'selected-day bg-blue-50 ring-1 ring-blue-600' : 'bg-slate-100/80'}` : ''}>
      {openDay && <button onClick={openDay}
        className={`mb-1.5 min-h-11 w-full rounded-xl text-sm font-semibold first-letter:uppercase hover:bg-blue-100 ${selected ? 'text-blue-700' : 'text-slate-700'}`}>
        {dateLabel(date, { weekday: 'short', day: 'numeric', month: 'short' })}
      </button>}
      {query.isLoading ? <Loading /> : query.isError ? <Retry retry={query.refetch} /> :
        <AppointmentList appointments={appointments} compact={!!openDay} refresh={query.refetch} />}
    </section>
  )
}
