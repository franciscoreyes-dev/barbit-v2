import { BarChart3, CalendarDays, Settings, Users } from 'lucide-react'
import { t } from '@/lib/i18n'
import { StaffLayout } from './StaffLayout'

export default function OwnerLayout() {
  return <StaffLayout items={[
    { to: '/owner/calendar', label: t('Calendar', 'Calendario'), Icon: CalendarDays },
    { to: '/owner/dashboard', label: t('Stats', 'Statistiche'), Icon: BarChart3 },
    { to: '/owner/barbers', label: t('Barbers', 'Barbieri'), Icon: Users },
    { to: '/owner/settings', label: t('Settings', 'Impostazioni'), Icon: Settings },
  ]} />
}
