import { t } from '@/lib/i18n'
import { ScheduleEditor } from '@/components/owner/ScheduleEditor'
import { MyBarber } from './MyBarber'

export default function ScheduleView() {
  return <MyBarber title={t('My schedule', 'I miei orari')}>{me => <ScheduleEditor barberId={me.id} />}</MyBarber>
}
