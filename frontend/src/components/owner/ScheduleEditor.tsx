import { DatePicker } from '@/components/ui/date-picker'
import { ActionButton } from '@/components/ui/action-button'
import { useNotify } from '@/components/ui/feedback'
import { useState } from 'react'
import { ChevronLeft, ChevronRight, Plus, Save, Trash2 } from 'lucide-react'
import { useSchedule, useUpsertSchedule, useExceptions, useAddException, useDeleteException } from '@/hooks/useAvailability'
import { useStaffShop } from '@/components/layout/StaffLayout'
import { Failure, field, Loading, panel, Retry, sectionTitle } from '@/components/layout/StaffUI'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Input } from '@/components/ui/input'
import { shopDay, t } from '@/lib/i18n'
import type { ApiScheduleDay } from '@/types'
import { dateLabel } from './DateControls'
import { moveDay } from './calendar'
import { validHours, weeklyHours } from './schedule'

type Props = { barberId: string }
const days = [t('Sunday', 'Domenica'), t('Monday', 'Lunedì'), t('Tuesday', 'Martedì'), t('Wednesday', 'Mercoledì'),
  t('Thursday', 'Giovedì'), t('Friday', 'Venerdì'), t('Saturday', 'Sabato')]
const invalidHours = t('End time must be after start time.', 'L’orario di fine deve essere successivo all’inizio.')

export function ScheduleEditor({ barberId }: Props) {
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[3fr_2fr]">
      <WeeklySchedule barberId={barberId} />
      <Exceptions barberId={barberId} />
    </div>
  )
}

function Hours({ label, start, end, onStart, onEnd }: {
  label: string
  start: string
  end: string
  onStart: (value: string) => void
  onEnd: (value: string) => void
}) {
  const invalid = !!start && !!end && !validHours(start, end)
  return (
    <div className="w-full min-w-0 sm:w-auto">
      <div className="flex items-center gap-2">
        <Input type="time" required value={start} onChange={e => onStart(e.target.value)}
          aria-label={`${t('Start time', 'Orario inizio')} ${label}`} className="min-w-0 flex-1 px-1.5 sm:w-32 sm:flex-none" />
        <span aria-hidden>–</span>
        <Input type="time" required value={end} onChange={e => onEnd(e.target.value)} aria-invalid={invalid}
          aria-label={`${t('End time', 'Orario fine')} ${label}`} className="min-w-0 flex-1 px-1.5 sm:w-32 sm:flex-none" />
      </div>
      {invalid && <Failure>{invalidHours}</Failure>}
    </div>
  )
}

function WeeklySchedule({ barberId }: Props) {
  const schedule = useSchedule(barberId)
  const save = useUpsertSchedule(barberId)
  const [draft, setDraft] = useState<ApiScheduleDay[]>()
  const hours = draft ?? weeklyHours(schedule.data ?? [])
  const valid = hours.every(day => !day.is_working || validHours(day.start_time, day.end_time))

  function change(index: number, patch: Partial<ApiScheduleDay>) {
    save.reset()
    setDraft(hours.map((day, i) => i === index ? { ...day, ...patch } : day))
  }

  return (
    <section className={panel}>
      <h2 className={sectionTitle}>{t('Weekly schedule', 'Orario settimanale')}</h2>
      {schedule.isLoading && <Loading />}
      {schedule.isError && <Retry retry={schedule.refetch} />}
      {schedule.data && <form onSubmit={event => {
        event.preventDefault()
        if (valid) save.mutate(hours, { onSuccess: () => setDraft(undefined) })
      }}>
        {!schedule.data.length && <p className="mt-2 text-sm text-slate-600">{t(
          'Review and save these suggested hours to open bookings.',
          'Controlla e salva gli orari proposti per aprire le prenotazioni.'
        )}</p>}
        <fieldset disabled={save.isPending} className="mt-2 min-w-0 divide-y divide-slate-100">
          {hours.map((day, index) => {
            const name = days[day.day_of_week]
            return (
              <div key={day.day_of_week} className="flex flex-wrap items-center justify-between gap-x-2 py-3">
                <label className="flex min-h-11 cursor-pointer items-center gap-3 text-base font-medium">
                  <input type="checkbox" className="schedule-switch" checked={day.is_working}
                    onChange={e => change(index, {
                      is_working: e.target.checked,
                      ...(!e.target.checked && !validHours(day.start_time, day.end_time) && { start_time: '09:00', end_time: '18:00' }),
                    })} />
                  {name}
                </label>
                {day.is_working ? <Hours label={name} start={day.start_time} end={day.end_time}
                  onStart={start_time => change(index, { start_time })} onEnd={end_time => change(index, { end_time })} /> :
                  <span className="text-sm text-slate-600">{t('Closed', 'Chiuso')}</span>}
              </div>
            )
          })}
        </fieldset>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <ActionButton type="submit" mutation={save} className="min-h-11 gap-2" disabled={!valid || save.isPending}>
            <Save size={16} aria-hidden />{t('Save schedule', 'Salva orario')}
          </ActionButton>
          {save.isError && <Failure />}
        </div>
      </form>}
    </section>
  )
}

function Exceptions({ barberId }: Props) {
  const { timezone } = useStaffShop()
  const today = shopDay(timezone)
  const [from, setFrom] = useState(today)
  const to = moveDay(from, 29)
  const exceptions = useExceptions(barberId, from, to)
  const add = useAddException(barberId)
  const remove = useDeleteException(barberId)
  const [confirm, setConfirm] = useState('')
  const [date, setDate] = useState('')
  const [off, setOff] = useState(false)
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [reason, setReason] = useState('')
  const notify = useNotify()
  const busy = remove.isPending || add.isPending
  const valid = date >= today && (off || validHours(start, end))
  const replacing = exceptions.data?.some(item => item.date === date)
  const previous = moveDay(from, -30)

  return (
    <section className={panel}>
      <h2 className={sectionTitle}>{t('Exceptions', 'Eccezioni')}</h2>
      <p className="mt-2 text-sm text-slate-600">
        {t('An exception replaces the weekly hours for one date, even on a closed day.',
          'Un’eccezione sostituisce l’orario di una data, anche nei giorni di chiusura.')}
      </p>
      <div className="mt-3 flex items-center justify-between gap-2 text-sm font-semibold">
        <Button size="icon" variant="ghost" aria-label={t('Previous 30 days', '30 giorni precedenti')}
          disabled={from <= today} onClick={() => setFrom(previous < today ? today : previous)}>
          <ChevronLeft size={18} aria-hidden />
        </Button>
        <span>{dateLabel(from)} – {dateLabel(to)}</span>
        <Button size="icon" variant="ghost" aria-label={t('Next 30 days', '30 giorni successivi')}
          onClick={() => setFrom(moveDay(from, 30))}>
          <ChevronRight size={18} aria-hidden />
        </Button>
      </div>
      {exceptions.isLoading && <Loading />}
      {exceptions.isError && <Retry retry={exceptions.refetch} />}
      {exceptions.data?.length === 0 && <p className="py-3 text-sm text-slate-600">{t('No exceptions in this period.', 'Nessuna eccezione nel periodo.')}</p>}
      {exceptions.data?.map(item => (
        <div key={item.date} className="flex items-center justify-between gap-2 border-t border-slate-100 py-2 text-sm">
          <div className="min-w-0">
            <p className="font-semibold">{dateLabel(item.date)} · {item.is_off ? t('Day off', 'Giorno libero') :
              `${item.start_time?.slice(0, 5)}–${item.end_time?.slice(0, 5)}`}</p>
            {item.reason && <p className="text-slate-600">{item.reason}</p>}
          </div>
          <Button variant="ghost" className="size-11 shrink-0 p-0 text-red-700" disabled={busy}
            aria-label={`${t('Remove exception', 'Rimuovi eccezione')} ${item.date}`}
            onClick={() => setConfirm(item.date)}><Trash2 size={16} aria-hidden /></Button>
        </div>
      ))}
      {remove.isError && <Failure />}
      <form className="mt-3 border-t border-slate-200 pt-4" onChange={() => { add.reset(); remove.reset() }}
        onSubmit={event => {
          event.preventDefault()
          if (!valid) return
          add.mutate({ date, is_off: off, start_time: off ? null : start, end_time: off ? null : end, reason: reason.trim() || null },
            { onSuccess: () => {
              if (date < from || date > to) setFrom(date)
              setDate('')
              setOff(false)
              setStart('')
              setEnd('')
              setReason('')
            } })
        }}>
        <fieldset disabled={busy} className="min-w-0 space-y-3">
          <div className={field}>
            <label htmlFor="exception-date">{t('Exception date', 'Data eccezione')}</label>
            <DatePicker id="exception-date" label={t('Exception date', 'Data eccezione')} className="w-full"
              min={today} today={today} value={date} onChange={day => { add.reset(); remove.reset(); setDate(day) }} />
          </div>
          <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={off} onChange={e => setOff(e.target.checked)} className="schedule-switch" />
            {t('Day off', 'Giorno libero')}
          </label>
          {!off && <Hours label={t('for exception', 'eccezione')} start={start} end={end} onStart={setStart} onEnd={setEnd} />}
          <label className={field}>
            <span>{t('Reason (optional)', 'Motivo (facoltativo)')}</span>
            <Input value={reason} onChange={e => setReason(e.target.value)} />
          </label>
          <ActionButton type="submit" mutation={add} successLabel={t('Exception saved', 'Eccezione salvata')} className="min-h-11 gap-2" disabled={!valid}>
            <Plus size={16} aria-hidden />{replacing
              ? t('Replace exception', 'Sostituisci eccezione') : t('Add exception', 'Aggiungi eccezione')}
          </ActionButton>
          {add.isError && <Failure />}
        </fieldset>
      </form>
      {confirm && <ConfirmDialog open pending={remove.isPending} variant="destructive" title={`${t('Remove exception for', 'Rimuovere l’eccezione del')} ${dateLabel(confirm)}?`}
        description={t('Weekly hours will apply again.', 'Verrà ripristinato l’orario settimanale.')}
        confirmLabel={t('Remove', 'Rimuovi')} onCancel={() => setConfirm('')}
        onConfirm={() => { add.reset(); remove.mutate(confirm, {
          onSuccess: () => notify(t('Exception removed', 'Eccezione rimossa')),
          onSettled: () => setConfirm(''),
        }) }} />}
    </section>
  )
}
