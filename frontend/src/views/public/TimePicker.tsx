import { useState } from 'react'
import { ArrowRight, Clock3 } from 'lucide-react'
import { useSlots } from '@/hooks/useSlots'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { locale, shopDay, shopTime, t } from '@/lib/i18n'
import { calendarDay, longDate, type Booking } from './customer'
import { Failure, Loading } from './CustomerUi'

interface Props {
  booking: Pick<Booking, 'barberId' | 'service' | 'timezone'>
  day: string
  onDay: (day: string) => void
  onContinue: (slot: string) => void
  taken?: string
}

const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' })
const dayNumber = new Intl.DateTimeFormat(locale, { day: 'numeric', timeZone: 'UTC' })
const choice = 'min-h-11 rounded-xl border text-sm font-bold transition-colors'
const available = 'border-slate-200 bg-white text-blue-900 hover:border-blue-600'
const selected = 'border-blue-700 bg-blue-700 text-white'

export default function TimePicker({ booking, day, onDay, onContinue, taken }: Props) {
  const { barberId, service, timezone } = booking
  const [slot, setSlot] = useState('')
  const today = shopDay(timezone)
  const valid = day >= today
  const query = useSlots(barberId, valid ? day : '', service.id)
  const slots = taken ? query.data?.filter(value => Date.parse(value) !== Date.parse(taken)) : query.data
  const refreshing = query.isFetching || query.isPending

  function selectDay(value: string) {
    setSlot('')
    onDay(value)
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor="booking-date" className="font-bold">{t('Date', 'Data')}</label>
        <Input id="booking-date" className="h-11 w-auto max-w-full rounded-xl text-base" type="date"
          min={today} value={day} onChange={event => selectDay(event.target.value)} />
      </div>
      <div className="grid grid-cols-7 gap-1 sm:gap-2">
        {Array.from({ length: 7 }, (_, i) => {
          const value = calendarDay(today, i)
          const date = new Date(value)
          return (
            <button type="button" key={value} onClick={() => selectDay(value)}
              aria-label={longDate(value, 'UTC')} aria-pressed={day === value}
              className={`${choice} py-2 ${day === value ? selected : available}`}>
              <span className="block text-xs font-medium capitalize">{weekday.format(date)}</span>
              <span className="text-lg">{dayNumber.format(date)}</span>
            </button>
          )
        })}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{t('Available times', 'Orari disponibili')}</h2>
        <p className="flex items-center gap-1.5 text-sm text-slate-600"><Clock3 size={15} aria-hidden />{timezone}</p>
      </div>
      <div aria-live="polite">
        {!valid ? <p>{t('Select today or a later date.', 'Scegli oggi o una data futura.')}</p>
          : refreshing ? <Loading />
          : query.isError ? <Failure retry={() => query.refetch()}>{t('Could not load times.', 'Impossibile caricare gli orari.')}</Failure>
          : slots?.length ? (
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
              {slots.map(value => (
                <button type="button" key={value} aria-pressed={slot === value} onClick={() => setSlot(value)}
                  className={`${choice} tabular-nums ${slot === value ? selected : available}`}>
                  {shopTime(value, timezone)}
                </button>
              ))}
            </div>
          ) : <p className="text-sm text-slate-600">{t('No times left. Try a different day.', 'Nessun orario disponibile. Prova un altro giorno.')}</p>}
      </div>
      {valid && !refreshing && !query.isError && slots?.includes(slot) && (
        <div className="sticky bottom-2">
          <Button size="lg" className="w-full gap-2 rounded-xl shadow-md" onClick={() => onContinue(slot)}>
            {t('Continue', 'Continua')} · {shopTime(slot, timezone)} <ArrowRight size={17} aria-hidden />
          </Button>
        </div>
      )}
    </div>
  )
}
