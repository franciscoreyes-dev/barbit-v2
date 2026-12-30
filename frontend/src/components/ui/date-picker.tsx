import { useState } from 'react'
import * as Popover from '@radix-ui/react-popover'
import { DayPicker } from 'react-day-picker'
import { it } from 'react-day-picker/locale'
import { format, parseISO } from 'date-fns'
import { CalendarDays } from 'lucide-react'
import { lang, t } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import './date-picker.css'

interface Props {
  id: string
  label: string
  value: string
  today: string
  min?: string
  className?: string
  onChange: (day: string) => void
}

export function DatePicker({ id, label, value, today, min, className, onChange }: Props) {
  const [open, setOpen] = useState(false)
  // Parse and format civil dates locally so UTC conversion never shifts the day.
  const selected = value ? parseISO(value) : undefined
  const earliest = min ? parseISO(min) : undefined
  const text = selected ? format(selected, 'dd/MM/yyyy') : t('Select date', 'Seleziona data')

  function choose(day: string) {
    if (day !== value) onChange(day)
    setOpen(false)
  }

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger id={id} type="button" className={cn('date-trigger', className)}
        aria-label={label + ', ' + text}>
        <span>{text}</span>
        <CalendarDays size={17} aria-hidden />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className="calendar-popover" aria-label={label} sideOffset={8} collisionPadding={10}
          onOpenAutoFocus={event => event.preventDefault()}>
          <DayPicker mode="single" required autoFocus animate navLayout="around" fixedWeeks showOutsideDays
            locale={lang === 'it' ? it : undefined} weekStartsOn={1}
            today={parseISO(today)} selected={selected} defaultMonth={selected ?? parseISO(today)}
            startMonth={earliest} endMonth={parseISO('9999-12-01')}
            disabled={earliest && { before: earliest }}
            onSelect={date => choose(format(date, 'yyyy-MM-dd'))} />
          <div className="calendar-footer">
            <Popover.Close type="button">{t('Cancel', 'Annulla')}</Popover.Close>
            <button type="button" onClick={() => choose(today)}>{t('Today', 'Oggi')}</button>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
