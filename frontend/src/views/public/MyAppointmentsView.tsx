import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, Clock3, MapPin, Scissors } from 'lucide-react'
import { isAxiosError } from 'axios'
import { useNotify } from '@/components/ui/feedback'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { useCancelAppointment, useMyAppointments } from '@/hooks/useAppointments'
import { customerToken, getDemo } from '@/lib/demo'
import { shopTime, t } from '@/lib/i18n'
import type { ApiAppointment } from '@/types'
import { action, BackLink, card, explore, Failure, Loading, Page, title } from './CustomerUi'
import { canCancel, longDate, price } from './customer'

const statuses = {
  confirmed: t('Confirmed', 'Confermato'),
  cancelled: t('Cancelled', 'Annullato'),
  completed: t('Completed', 'Completato'),
  no_show: t('No-show', 'Assente'),
}

function Appointment({ item, now, pending, onCancel }: {
  item: ApiAppointment
  now: number
  pending: boolean
  onCancel: () => void
}) {
  const { start_time, end_time, timezone, status } = item
  const upcoming = status === 'confirmed' && Date.parse(start_time) > now

  return (
    <article className={card}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xl font-semibold text-slate-900">{item.service_name}</h3>
        <span className={`rounded-xl px-3 py-1 text-[13px] font-medium ${upcoming ? 'bg-blue-50 text-blue-700' : 'bg-slate-100 text-slate-700'}`}>
          {statuses[status]}
        </span>
      </div>
      <div className="mt-4 space-y-2 text-sm text-slate-700 [&>p]:flex [&>p]:items-center [&>p]:gap-2 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-slate-500">
        <p><CalendarDays aria-hidden />{longDate(start_time, timezone)}</p>
        <p><Clock3 aria-hidden />{shopTime(start_time, timezone)} – {shopTime(end_time, timezone)} · {timezone}</p>
        <p><MapPin aria-hidden />{item.shop_name}</p>
        <p><Scissors aria-hidden />{item.barber_name}</p>
      </div>
      {(item.price != null || upcoming) && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4">
          {item.price != null && <strong className="text-slate-900">{price(item.price)}</strong>}
          {canCancel(item, now) ? (
            <Button className="min-h-11 rounded-xl text-red-700" variant="outline" disabled={pending} onClick={onCancel}>
              {t('Cancel appointment', 'Annulla appuntamento')}
            </Button>
          ) : upcoming && <p className="text-sm text-slate-600">{t('Less than 12 hours left. Contact the shop to make changes.', 'Mancano meno di 12 ore. Per modifiche contatta il salone.')}</p>}
        </div>
      )}
    </article>
  )
}

export default function MyAppointmentsView() {
  const demo = getDemo()
  const token = customerToken() ?? (demo?.role === 'customer' ? demo.token : null)
  const appointments = useMyAppointments(token)
  const notify = useNotify()
  const cancel = useCancelAppointment(token)
  const [selected, setSelected] = useState<ApiAppointment | null>(null)
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  const upcoming: ApiAppointment[] = []
  const history: ApiAppointment[] = []
  for (const item of appointments.data ?? []) {
    if (item.status === 'confirmed' && Date.parse(item.start_time) > now) upcoming.push(item)
    else history.push(item)
  }
  upcoming.sort((a, b) => Date.parse(a.start_time) - Date.parse(b.start_time))
  history.sort((a, b) => Date.parse(b.start_time) - Date.parse(a.start_time))
  const expired = isAxiosError(appointments.error) && appointments.error.response?.status === 401

  function confirm() {
    if (!selected || cancel.isPending) return
    setNow(Date.now())
    if (!canCancel(selected, Date.now())) {
      setSelected(null)
      notify(t('The cancellation window has closed.', 'Il termine di annullamento è scaduto.'), true)
      return
    }
    cancel.mutate(selected.id, {
      onSuccess: () => notify(t('Appointment cancelled.', 'Appuntamento annullato.')),
      onSettled: () => setSelected(null),
    })
  }

  return (
    <Page>
      <BackLink />
      <h1 className={`${title} mb-3`}>{t('My appointments', 'I miei appuntamenti')}</h1>
      <p className="mb-6 text-sm text-slate-600">{t('You can cancel up to 12 hours before the appointment.', 'Puoi annullare fino a 12 ore prima dell’appuntamento.')}</p>
      {appointments.isLoading && <Loading />}
      {appointments.isError && !expired && (
        <Failure retry={() => appointments.refetch()}>{t('Could not load appointments.', 'Impossibile caricare gli appuntamenti.')}</Failure>
      )}
      {(!token || expired || appointments.data?.length === 0) && (
        <div className={`${card} space-y-4 text-center`}>
          <CalendarDays className="mx-auto text-slate-500" size={32} aria-hidden />
          <p>{expired ? t('Your session has expired.', 'La sessione è scaduta.')
            : !token ? t('Book and verify your number to see appointments here.', 'Prenota e verifica il numero per vedere qui i tuoi appuntamenti.')
            : t('No appointments yet.', 'Non hai ancora appuntamenti.')}</p>
          <Link className={action} to={explore}>{t('Find a barber', 'Trova un barbiere')}</Link>
        </div>
      )}
      {cancel.isError && <Failure>{t('Could not cancel. Check the appointment and try again.', 'Annullamento non riuscito. Controlla l’appuntamento e riprova.')}</Failure>}
      {!expired && [
        { heading: t('Upcoming', 'In programma'), items: upcoming },
        { heading: t('History', 'Storico'), items: history },
      ].map(({ heading, items }) => items.length > 0 && (
        <section key={heading} className="mt-6 space-y-4">
          <h2 className="section-title">{heading}</h2>
          {items.map(item => (
            <Appointment key={item.id} item={item} now={now} pending={cancel.isPending} onCancel={() => { cancel.reset(); setSelected(item) }} />
          ))}
        </section>
      ))}
      <ConfirmDialog pending={cancel.isPending} open={!!selected} onCancel={() => setSelected(null)} onConfirm={confirm}
        title={t('Cancel this appointment?', 'Annullare questo appuntamento?')}
        description={selected ? `${selected.service_name} · ${longDate(selected.start_time, selected.timezone)} · ${shopTime(selected.start_time, selected.timezone)}` : undefined}
        confirmLabel={t('Yes, cancel', 'Sì, annulla')} variant="destructive" />
    </Page>
  )
}
