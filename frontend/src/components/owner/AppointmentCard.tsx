import { useEffect, useState } from 'react'
import { ActionButton } from '@/components/ui/action-button'
import { useNotify } from '@/components/ui/feedback'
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
  const notify = useNotify()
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
    if (canRecordOutcome(appt, Date.now())) update.mutate({ id: appt.id, status }, {
      onSuccess: () => notify(`${customer} · ${statusLabels[status]}`),
      onError: () => refresh(),
    })
  }

  return (
    <article aria-label={label} className={`min-w-0 border border-slate-200 bg-white ${compact ? 'rounded-xl p-2.5' : 'rounded-2xl p-4 sm:p-5'}`}>
      <div className={compact ? 'space-y-2' : 'flex flex-wrap items-start gap-3'}>
        <div className={compact ? 'text-xs' : 'flex w-full items-center gap-2 text-sm sm:w-32 sm:flex-col sm:items-start sm:gap-1'}>
          <div className="font-semibold tabular-nums text-slate-900">
            <time dateTime={appt.start_time}>{start}</time> – <time dateTime={appt.end_time}>{shopTime(appt.end_time, timezone)}</time>
          </div>
          <span role="status" className={`inline-block rounded-lg px-2 py-1 text-xs font-medium ${status === 'no_show' ? 'bg-red-50 text-red-700' : status === 'completed' ? 'bg-slate-100 text-slate-700' : 'bg-blue-50 text-blue-700'}`}>
            {statusLabels[status]}
          </span>
        </div>
        <div className={compact ? 'text-[13px]' : 'min-w-0 flex-1 text-sm'}>
          <p className={compact ? 'text-sm font-semibold' : 'text-lg font-semibold leading-tight'}>{customer}</p>
          <p className="mt-1 text-slate-600">{appt.service_name}{appt.price != null && ` · ${euros(appt.price)}`}</p>
          {'barber_name' in appt && <p className="mt-1 font-medium text-slate-700">{appt.barber_name}</p>}
          {appt.notes && <p className="mt-1 text-slate-600">{appt.notes}</p>}
        </div>
        {!compact && <a href={`tel:${appt.customer_phone}`} aria-label={`${t('Call', 'Chiama')} ${customer}`}
          className="grid size-11 place-items-center rounded-xl border border-slate-200 text-slate-700 hover:bg-blue-50">
          <Phone size={17} aria-hidden />
        </a>}
      </div>
      {elapsed && !update.isSuccess && (
        <div className={`mt-3 grid gap-2 ${compact ? '' : 'grid-cols-2 sm:ml-auto sm:max-w-xs'}`}>
          <ActionButton mutation={update.variables?.status === 'completed' ? update : undefined}
            onClick={() => record('completed')} disabled={update.isPending}
            className="gap-1 px-1 text-[13px]">
            <Check size={15} aria-hidden />{t('Complete', 'Completa')}
          </ActionButton>
          <ActionButton variant="outline" mutation={update.variables?.status === 'no_show' ? update : undefined}
            onClick={() => record('no_show')} disabled={update.isPending}
            className="gap-1 px-1 text-[13px] font-medium text-red-700 hover:bg-red-50">
            <UserX size={15} aria-hidden />{t('No-show', 'Assente')}
          </ActionButton>
        </div>
      )}
      {update.isError && <Failure>{t('Could not update. Check the latest status and retry.', 'Modifica non riuscita. Controlla lo stato e riprova.')}</Failure>}
    </article>
  )
}
