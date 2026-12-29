import { MotionPanel } from '@/components/ui/motion-panel'
import { locale } from '@/lib/i18n'

const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' })
const fullDate = new Intl.DateTimeFormat(locale, { dateStyle: 'full', timeZone: 'UTC' })

export function DayStrip({ days, today, selected, onSelect }: {
  days: string[]
  today: string
  selected: string
  onSelect: (date: string) => void
}) {
  const index = days.indexOf(selected)
  return (
    <MotionPanel position={days[0]}>
      <div className="day-strip relative grid grid-cols-7 gap-1 sm:gap-2">
        {days.map(day => {
          const date = new Date(day + 'T00:00:00Z')
          return <button key={day} type="button" className="pick relative min-w-0 py-2 sm:py-3"
            aria-pressed={day === selected} aria-current={day === today ? 'date' : undefined}
            aria-label={fullDate.format(date)} onClick={() => onSelect(day)}>
            <span className="block text-xs font-medium capitalize sm:text-sm">{weekday.format(date)}</span>
            <span className="text-lg font-semibold">{date.getUTCDate()}</span>
            {day === today && <span className="absolute inset-x-0 bottom-1 mx-auto size-1 rounded-full bg-blue-600" />}
          </button>
        })}
        {index >= 0 && <span aria-hidden className="day-marker" style={{
          translate: `calc(${index} * (100% + var(--day-gap))) 0`,
        }} />}
      </div>
    </MotionPanel>
  )
}
