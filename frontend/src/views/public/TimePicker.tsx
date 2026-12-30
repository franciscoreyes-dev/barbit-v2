import { BookingBar } from '@/components/layout/MobileDock'
import { MotionPanel } from '@/components/ui/motion-panel'
import { useState } from 'react'
import { ArrowRight, Clock3 } from 'lucide-react'
import { useSlots } from '@/hooks/useSlots'
import { Button } from '@/components/ui/button'
import { DatePicker } from '@/components/ui/date-picker'
import { DayStrip } from '@/components/ui/day-strip'
import { shopDay, shopTime, t } from '@/lib/i18n'
import { calendarDay, type Booking } from './customer'
import { Failure, Loading } from './CustomerUi'

interface Props {
  booking: Pick<Booking, 'barberId' | 'service' | 'timezone'>
  day: string
  onDay: (day: string) => void
  onContinue: (slot: string) => void
  taken?: string
}

export default function TimePicker({ booking, day, onDay, onContinue, taken }: Props) {
  const { barberId, service, timezone } = booking
  const [slot, setSlot] = useState('')
  const today = shopDay(timezone)
  const valid = day >= today
  // Keep the selected date in a stable seven-day window, including future weeks.
  const weeksAhead = valid ? Math.floor((Date.parse(day) - Date.parse(today)) / (7 * 86_400_000)) : 0
  const firstDay = calendarDay(today, weeksAhead * 7)
  const query = useSlots(barberId, valid ? day : '', service.id)
  const slots = taken ? query.data?.filter(value => Date.parse(value) !== Date.parse(taken)) : query.data
  const refreshing = query.isFetching || query.isPending

  const canContinue = valid && !refreshing && !query.isError && !!slot && !!slots?.includes(slot)

  function selectDay(value: string) {
    setSlot('')
    onDay(value)
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor="booking-date" className="text-lg font-semibold">{t('Date', 'Data')}</label>
        <DatePicker id="booking-date" label={t('Date', 'Data')} className="w-40"
          min={today} today={today} value={day} onChange={selectDay} />
      </div>
      <DayStrip days={Array.from({ length: 7 }, (_, i) => calendarDay(firstDay, i))}
        today={today} selected={day} onSelect={selectDay} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{t('Available times', 'Orari disponibili')}</h2>
        <p className="flex items-center gap-1.5 text-sm text-slate-600"><Clock3 size={15} aria-hidden />{timezone}</p>
      </div>
      <div aria-live="polite">
        <MotionPanel position={day} loading={valid && refreshing}>
          {!valid ? <p>{t('Select today or a later date.', 'Scegli oggi o una data futura.')}</p>
            : refreshing ? <Loading />
            : query.isError ? <Failure retry={() => query.refetch()}>{t('Could not load times.', 'Impossibile caricare gli orari.')}</Failure>
            : slots?.length ? (
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                {slots.map(value => (
                  <button type="button" key={value} aria-pressed={slot === value} onClick={() => setSlot(value)}
                    className="pick tabular-nums">
                    {shopTime(value, timezone)}
                  </button>
                ))}
              </div>
            ) : <p className="text-sm text-slate-600">{t('No times left. Try a different day.', 'Nessun orario disponibile. Prova un altro giorno.')}</p>}
        </MotionPanel>
      </div>
      <BookingBar>
        <Button size="lg" className="w-full" disabled={!canContinue} onClick={() => onContinue(slot)}>
          <ArrowRight size={17} aria-hidden />{t('Continue', 'Continua')}{canContinue && <span key={slot} className="selection-value">· {shopTime(slot, timezone)}</span>}
        </Button>
      </BookingBar>
    </div>
  )
}
