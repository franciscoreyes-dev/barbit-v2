import { MotionPanel } from '@/components/ui/motion-panel'
import { useState } from 'react'
import { useBarberAppointments } from '@/hooks/useAppointments'
import { useStaffShop } from '@/components/layout/StaffLayout'
import { Loading, Retry } from '@/components/layout/StaffUI'
import { DateControls } from '@/components/owner/DateControls'
import { AppointmentList } from '@/components/owner/DayColumn'
import { calendarStart } from '@/components/owner/calendar'
import { selectedDay } from '@/lib/demo'
import { shopDay, t } from '@/lib/i18n'
import { MyBarber } from './MyBarber'

export default function CalendarView() {
  return <MyBarber title={t('My calendar', 'Il mio calendario')}>{me => <Calendar barberId={me.id} />}</MyBarber>
}

function Calendar({ barberId }: { barberId: string }) {
  const { timezone } = useStaffShop()
  const today = shopDay(timezone)
  const [date, setDate] = useState(() => calendarStart(selectedDay(), today))
  const query = useBarberAppointments(barberId, date)
  return (
    <>
      <DateControls date={date} today={today} onChange={setDate} strip />
      <MotionPanel position={date} loading={query.isLoading}>
        {query.isLoading ? <Loading /> : query.isError ? <Retry retry={query.refetch} /> :
          <AppointmentList appointments={query.data ?? []} refresh={query.refetch} />}
      </MotionPanel>
    </>
  )
}
