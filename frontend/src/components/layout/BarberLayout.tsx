import { CalendarDays, Clock, Scissors } from 'lucide-react'
import { t } from '@/lib/i18n'
import { StaffLayout } from './StaffLayout'

export default function BarberLayout() {
  return <StaffLayout items={[
    { to: '/barber/calendar', label: t('Calendar', 'Calendario'), Icon: CalendarDays },
    { to: '/barber/services', label: t('Services', 'Servizi'), Icon: Scissors },
    { to: '/barber/schedule', label: t('Schedule', 'Orari'), Icon: Clock },
  ]} />
}
