import { t } from '@/lib/i18n'
import { ServiceEditor } from '@/components/owner/ServiceEditor'
import { MyBarber } from './MyBarber'

export default function ServicesView() {
  return <MyBarber title={t('My services', 'I miei servizi')}>{me => <ServiceEditor barberId={me.id} />}</MyBarber>
}
