import { useEffect, useState } from 'react'
import { Check, Phone, UserX } from 'lucide-react'
import { useUpdateAppointmentStatus } from '@/hooks/useAppointments'
import { useStaffShop } from '@/components/layout/StaffLayout'
import { euros, Failure } from '@/components/layout/StaffUI'
import { shopTime, t } from '@/lib/i18n'
import type { ApiBarberAppointment, ApiShopAppointment } from '@/types'
import { canRecordOutcome } from './calendar'

const statusLabels = {
  confirmed: t('Confirmed', 'Confermato'),
  cancelled: t('Cancelled', 'Annullato'),
  completed: t('Completed', 'Completato'),
  no_show: t('No-show', 'Assente'),
}

interface Props {
  appt: ApiBarberAppointment | ApiShopAppointment
  compact?: boolean
  refresh: () => void
}

export function AppointmentCard({ appt, compact, refresh }: Props) {
  const { timezone } = useStaffShop()
  const update = useUpdateAppointmentStatus()
  const [now, setNow] = useState(Date.now)
  const elapsed = canRecordOutcome(appt, now)
  useEffect(() => {
    if (appt.status !== 'confirmed' || elapsed) return
    const delay = Date.parse(appt.end_time) - Date.now()
    if (!Number.isFinite(delay)) return
    const timer = window.setTimeout(() => setNow(Date.now()), Math.min(2_147_483_647, Math.max(delay, 1)))
    return () => window.clearTimeout(timer)
  }, [appt.end_time, appt.status, elapsed, now])

  const start = shopTime(appt.start_time, timezone)
  const customer = appt.customer_name || appt.customer_phone
  const label = `${start} · ${customer} · ${appt.service_name}`
  const status = update.isSuccess ? update.variables.status : appt.status
  const record = (status: 'completed' | 'no_show') => {
    if (canRecordOutcome(appt, Date.now())) update.mutate({ id: appt.id, status }, { onError: () => refresh() })
  }

  return (
    <article aria-label={label} className={`min-w-0 rounded-xl border border-slate-200 bg-white ${compact ? 'p-2.5' : 'p-4 sm:p-5'}`}>
      <div className={compact ? 'space-y-2' : 'flex flex-wrap items-start gap-3'}>
        <div className={compact ? 'text-xs' : 'flex w-full items-center gap-2 text-sm sm:w-32 sm:flex-col sm:items-start sm:gap-1'}>
          <div className="font-bold tabular-nums text-blue-700">
            <time dateTime={appt.start_time}>{start}</time> – <time dateTime={appt.end_time}>{shopTime(appt.end_time, timezone)}</time>
          </div>
          <span role="status" className={`inline-block rounded-full px-2 py-1 text-xs font-semibold ${status === 'no_show' ? 'bg-[#fae8df] text-[#913c26]' : status === 'completed' ? 'bg-slate-100 text-slate-700' : 'bg-blue-50 text-blue-700'}`}>
            {statusLabels[status]}
          </span>
        </div>
        <div className={compact ? 'text-xs' : 'min-w-0 flex-1 text-sm'}>
          <p className="font-bold">{customer}</p>
          <p className="mt-1 text-slate-600">{appt.service_name}{appt.price != null && ` · ${euros(appt.price)}`}</p>
          {'barber_name' in appt && <p className="mt-1 font-semibold text-blue-700">{appt.barber_name}</p>}
          {appt.notes && <p className="mt-1 text-slate-600">{appt.notes}</p>}
        </div>
        {!compact && <a href={`tel:${appt.customer_phone}`} aria-label={`${t('Call', 'Chiama')} ${customer}`}
          className="grid size-11 place-items-center rounded-full bg-slate-50 text-blue-700 hover:bg-blue-50">
          <Phone size={17} aria-hidden />
        </a>}
      </div>
      {elapsed && !update.isSuccess && (
        <div className={`mt-3 grid gap-2 ${compact ? '' : 'grid-cols-2 sm:ml-auto sm:max-w-xs'}`}>
          <button onClick={() => record('completed')} disabled={update.isPending}
            className="flex min-h-11 items-center justify-center gap-1 rounded-lg bg-blue-600 px-1 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60">
            <Check size={15} aria-hidden />{t('Complete', 'Completa')}
          </button>
          <button onClick={() => record('no_show')} disabled={update.isPending}
            className="flex min-h-11 items-center justify-center gap-1 rounded-lg border border-slate-200 px-1 text-xs font-semibold text-[#913c26] hover:bg-[#fae8df] disabled:opacity-60">
            <UserX size={15} aria-hidden />{t('No-show', 'Assente')}
          </button>
        </div>
      )}
      {update.isError && <Failure>{t('Could not update. Check the latest status and retry.', 'Modifica non riuscita. Controlla lo stato e riprova.')}</Failure>}
    </article>
  )
}
