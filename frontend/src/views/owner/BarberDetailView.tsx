import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Save } from 'lucide-react'
import { useShopBarbers, useUpdateBarber } from '@/hooks/useBarbers'
import { useStaffShop } from '@/components/layout/StaffLayout'
import { Failure, field, Loading, PageTitle, panel, Retry, Saved, sectionTitle } from '@/components/layout/StaffUI'
import { ScheduleEditor } from '@/components/owner/ScheduleEditor'
import { ServiceEditor } from '@/components/owner/ServiceEditor'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { t } from '@/lib/i18n'
import type { ApiBarber } from '@/types'

export default function BarberDetailView() {
  const { id } = useParams()
  const shop = useStaffShop()
  const barbers = useShopBarbers(shop.id)
  const barber = barbers.data?.find(b => b.id === id)

  return (
    <div className="mx-auto max-w-5xl">
      <Link to="/owner/barbers" className="mb-3 inline-flex min-h-11 items-center gap-2 text-sm font-bold text-blue-700">
        <ArrowLeft size={16} aria-hidden />{t('Back to barbers', 'Torna ai barbieri')}
      </Link>
      {barbers.isLoading ? <Loading /> : !barber ? (
        <Retry retry={barbers.refetch} message={barbers.isError ? undefined : t('Barber not found.', 'Barbiere non trovato.')} />
      ) : (
        <div key={barber.id}>
          <PageTitle title={barber.name} detail={`${shop.name} · ${shop.timezone}`} />
          <div className="space-y-7">
            <Profile barber={barber} />
            <ServiceEditor barberId={barber.id} />
            <ScheduleEditor barberId={barber.id} />
          </div>
        </div>
      )}
    </div>
  )
}

function Profile({ barber }: { barber: ApiBarber }) {
  const shop = useStaffShop()
  const update = useUpdateBarber(shop.id)
  const [name, setName] = useState(barber.name)

  return (
    <section className={panel}>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h2 className={sectionTitle}>{t('Profile', 'Profilo')}</h2>
        <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
          {barber.is_active ? t('Active', 'Attivo') : t('Inactive', 'Inattivo')}
        </span>
      </div>
      <form className="flex flex-wrap items-end gap-3" onSubmit={event => {
        event.preventDefault()
        update.mutate({ id: barber.id, name: name.trim() }, { onSuccess: () => setName(name.trim()) })
      }}>
        <label className={field + ' flex-1'}>
          <span>{t('Barber name', 'Nome barbiere')}</span>
          <Input id="barber-name" required value={name} disabled={update.isPending}
            onChange={e => { setName(e.target.value); update.reset() }} />
        </label>
        <Button type="submit" className="gap-2" disabled={update.isPending || !name.trim() || name.trim() === barber.name}>
          <Save size={16} aria-hidden />{update.isPending ? t('Saving…', 'Salvataggio…') : t('Save', 'Salva')}
        </Button>
      </form>
      {update.isSuccess && <Saved>{t('Name updated', 'Nome aggiornato')}</Saved>}
      {update.isError && <Failure />}
    </section>
  )
}
