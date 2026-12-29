import { usePanelMotion } from '@/components/ui/motion-panel'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { DayStrip } from '@/components/ui/day-strip'
import { Input } from '@/components/ui/input'
import { locale, t } from '@/lib/i18n'
import { moveDay, weekOf } from './calendar'

export function dateLabel(day: string, options: Intl.DateTimeFormatOptions = { dateStyle: 'medium' }) {
  return new Date(day + 'T00:00:00Z').toLocaleDateString(locale, { ...options, timeZone: 'UTC' })
}

export function PeriodSwitch({ week, onChange }: { week: boolean; onChange: (week: boolean) => void }) {
  return (
    <div role="group" aria-label={t('View', 'Vista')} className="flex gap-2">
      {[false, true].map(value => (
        <button key={String(value)} aria-pressed={week === value} onClick={() => onChange(value)}
          className="pick px-4">
          {value ? t('Week', 'Settimana') : t('Day', 'Giorno')}
        </button>
      ))}
    </div>
  )
}

interface Props {
  date: string
  today: string
  week?: boolean
  onChange: (date: string) => void
  strip?: boolean
}

export function DateControls({ date, today, week, onChange, strip }: Props) {
  const heading = usePanelMotion<HTMLHeadingElement>(date + Number(week))
  const days = weekOf(date)
  const step = week ? 7 : 1
  const arrow = 'grid size-11 shrink-0 place-items-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-blue-50'
  return (
    <div className="mb-5">
      <div className="grid grid-cols-[1fr_auto] items-center gap-x-2 gap-y-3 md:grid-cols-[1fr_auto_auto]">
        <h2 ref={heading} aria-live="polite" className="text-xl font-semibold first-letter:uppercase sm:text-2xl">
          {week ? `${dateLabel(days[0], { day: 'numeric', month: 'short' })} – ${dateLabel(days[6])}` : dateLabel(date, { dateStyle: 'full' })}
        </h2>
        <div className="col-span-2 row-start-2 flex items-center gap-1.5 md:col-span-1 md:col-start-2 md:row-start-1">
          <button className={arrow} onClick={() => onChange(moveDay(date, -step))}
            aria-label={week ? t('Previous week', 'Settimana precedente') : t('Previous day', 'Giorno precedente')}>
            <ChevronLeft size={18} aria-hidden />
          </button>
          <Input id="cal-date" type="date" max="9999-12-31" aria-label={t('Select date', 'Seleziona data')} value={date}
            onChange={e => { if (e.target.value && e.target.validity.valid) onChange(e.target.value) }}
            className="h-11 min-w-0 flex-1 px-2 md:w-40 md:flex-none" />
          <button className={arrow} onClick={() => onChange(moveDay(date, step))}
            aria-label={week ? t('Next week', 'Settimana successiva') : t('Next day', 'Giorno successivo')}>
            <ChevronRight size={18} aria-hidden />
          </button>
        </div>
        <button className="min-h-11 rounded-xl px-2 text-sm font-semibold text-blue-700 hover:bg-blue-50"
          onClick={() => onChange(today)}>{t('Today', 'Oggi')}</button>
      </div>
      {strip && <div className="mt-4"><DayStrip days={days} selected={date} today={today} onSelect={onChange} /></div>}
    </div>
  )
}
