import { MotionPanel } from '@/components/ui/motion-panel'
import { useState } from 'react'
import { useStaffShop } from '@/components/layout/StaffLayout'
import { PageTitle } from '@/components/layout/StaffUI'
import { useBarberFilter } from '@/components/owner/BarberFilterStrip'
import { calendarStart, weekOf } from '@/components/owner/calendar'
import { DateControls, PeriodSwitch } from '@/components/owner/DateControls'
import { DayColumn } from '@/components/owner/DayColumn'
import { selectedDay } from '@/lib/demo'
import { shopDay, t } from '@/lib/i18n'

export default function DashboardView() {
  const shop = useStaffShop()
  const today = shopDay(shop.timezone)
  const [date, setDate] = useState(() => calendarStart(selectedDay(), today))
  const [week, setWeek] = useState(() => window.matchMedia('(min-width: 1024px)').matches)
  const { ids, filter } = useBarberFilter()
  return (
    <>
      <PageTitle title={t('Calendar', 'Calendario')} detail={`${shop.name} · ${shop.timezone}`}>
        <PeriodSwitch week={week} onChange={setWeek} />
      </PageTitle>
      <DateControls date={date} today={today} week={week} onChange={setDate} strip={!week} />
      {filter}
      <MotionPanel position={date + Number(week)} filter={ids.join()}>
        {week ? (
          <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-7">
            {weekOf(date).map(day => (
              <DayColumn key={day} date={day} ids={ids} selected={date === day}
                openDay={() => { setDate(day); setWeek(false) }} />
            ))}
          </div>
        ) : <DayColumn date={date} ids={ids} />}
      </MotionPanel>
    </>
  )
}
