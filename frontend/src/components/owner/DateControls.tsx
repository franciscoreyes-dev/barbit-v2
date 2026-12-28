import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { locale, t } from '@/lib/i18n'
import { moveDay, weekOf } from './calendar'

export function dateLabel(day: string, options: Intl.DateTimeFormatOptions = { dateStyle: 'medium' }) {
  return new Date(day + 'T00:00:00Z').toLocaleDateString(locale, { ...options, timeZone: 'UTC' })
}

export function PeriodSwitch({ week, onChange }: { week: boolean; onChange: (week: boolean) => void }) {
  return (
    <div role="group" aria-label={t('View', 'Vista')} className="flex rounded-xl border border-slate-200 bg-white p-1">
      {[false, true].map(value => (
        <button key={String(value)} aria-pressed={week === value} onClick={() => onChange(value)}
          className={`min-h-10 rounded-lg px-4 text-sm font-semibold ${week === value ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-50'}`}>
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
  const days = weekOf(date)
  const step = week ? 7 : 1
  const arrow = 'grid size-11 shrink-0 place-items-center rounded-lg border border-slate-200 bg-white text-blue-700 hover:bg-blue-50'
  return (
    <div className="mb-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 aria-live="polite" className="text-xl font-semibold first-letter:uppercase sm:text-2xl">
          {week ? `${dateLabel(days[0], { day: 'numeric', month: 'short' })} – ${dateLabel(days[6])}` : dateLabel(date, { dateStyle: 'full' })}
        </h2>
        <div className="flex w-full items-center gap-1.5 sm:w-auto">
          <button className={arrow} onClick={() => onChange(moveDay(date, -step))}
            aria-label={week ? t('Previous week', 'Settimana precedente') : t('Previous day', 'Giorno precedente')}>
            <ChevronLeft size={18} aria-hidden />
          </button>
          <Input id="cal-date" type="date" max="9999-12-31" aria-label={t('Select date', 'Seleziona data')} value={date}
            onChange={e => { if (e.target.value && e.target.validity.valid) onChange(e.target.value) }}
            className="h-11 min-w-0 flex-1 px-2 sm:w-40 sm:flex-none" />
          <button className={arrow} onClick={() => onChange(moveDay(date, step))}
            aria-label={week ? t('Next week', 'Settimana successiva') : t('Next day', 'Giorno successivo')}>
            <ChevronRight size={18} aria-hidden />
          </button>
          <button className="min-h-11 rounded-lg px-2 text-sm font-bold text-blue-700 hover:bg-blue-50"
            onClick={() => onChange(today)}>{t('Today', 'Oggi')}</button>
        </div>
      </div>
      {strip && (
        <div className="mt-4 grid grid-cols-7 gap-1 rounded-2xl border border-slate-200 bg-white p-1.5 sm:gap-2">
          {days.map(day => (
            <button key={day} onClick={() => onChange(day)} aria-pressed={day === date}
              aria-current={day === today ? 'date' : undefined} aria-label={dateLabel(day, { dateStyle: 'full' })}
              className={`flex min-w-0 flex-col items-center rounded-xl py-2 ${day === date ? 'bg-blue-600 text-white' : day === today ? 'bg-blue-50 text-blue-700' : 'text-slate-700 hover:bg-slate-50'}`}>
              <span className="text-[11px] font-semibold uppercase">{dateLabel(day, { weekday: 'short' })}</span>
              <span className="text-lg font-bold tabular-nums">{Number(day.slice(-2))}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
