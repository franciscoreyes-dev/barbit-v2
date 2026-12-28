import { Link, useParams } from 'react-router-dom'
import { ArrowRight, MapPin } from 'lucide-react'
import { useShopBySlug } from '@/hooks/useShops'
import { BarberAvatar } from '@/components/ui/barber-avatar'
import { getDemo } from '@/lib/demo'
import { t } from '@/lib/i18n'
import type { ApiBarber } from '@/types'
import { action, BackLink, card, Failure, Loading, Page, title } from './CustomerUi'
import { bookingUrl, price } from './customer'
import Storefront from './Storefront'

function BarberCard({ barber, slug }: { barber: ApiBarber; slug: string }) {
  const services = barber.services.filter(service => service.is_active)
  return (
    <article className={card}>
      <div className="flex flex-wrap items-center gap-3">
        <BarberAvatar name={barber.name} size="lg" className="bg-blue-100 text-blue-800" />
        <h3 className="min-w-24 flex-1 text-xl font-semibold text-blue-900">{barber.name}</h3>
        {services.length > 0 && (
          <Link className={action} to={bookingUrl(barber.id, slug)}>
            {t('Book', 'Prenota')}<span className="sr-only"> {t('with', 'con')} {barber.name}</span><ArrowRight size={16} aria-hidden />
          </Link>
        )}
      </div>
      {services.length === 0 && <p className="mt-4 text-sm text-slate-600">{t('No services available.', 'Nessun servizio disponibile.')}</p>}
      <ul className="mt-4 divide-y divide-slate-100 text-sm">
        {services.map(service => (
          <li key={service.id} className="flex items-baseline gap-3 py-3 last:pb-0">
            <span className="flex-1 font-semibold">{service.name}</span>
            <span className="text-slate-600">{service.duration_minutes} {t('min', 'min')}</span>
            {service.price != null && <strong className="whitespace-nowrap text-blue-800">{price(service.price)}</strong>}
          </li>
        ))}
      </ul>
    </article>
  )
}

export default function ShopView() {
  const { slug = '' } = useParams()
  const { data, isLoading, refetch } = useShopBySlug(slug)
  if (isLoading) return <Page><Loading /></Page>
  if (!data?.shop || !Array.isArray(data.barbers)) return (
    <Page><BackLink /><Failure retry={() => refetch()}>{t('Shop unavailable.', 'Salone non disponibile.')}</Failure></Page>
  )

  const { shop } = data
  const first = getDemo()?.barberId
  const barbers = data.barbers.filter(b => b.is_active)
    .sort((a, b) => Number(b.id === first) - Number(a.id === first))
  const address = [shop.address, shop.city].filter(Boolean).join(', ')
  return (
    <Page wide>
      <BackLink />
      <div className="grid items-start gap-7 md:grid-cols-[2fr_3fr] md:gap-10">
        <div className="overflow-hidden rounded-3xl bg-[#f7e6cb]">
          <div className="p-6 sm:p-8">
            <h1 className={title}>{shop.name}</h1>
            {address && <p className="mt-3 flex items-center gap-2 text-sm text-slate-700"><MapPin size={16} aria-hidden />{address}</p>}
          </div>
          <div className="hidden px-5 md:block"><Storefront /></div>
        </div>
        <section className="space-y-4">
          <h2 className="text-2xl font-semibold text-blue-900">{t('Choose your barber', 'Scegli il tuo barbiere')}</h2>
          {barbers.length === 0 && <p className="text-slate-600">{t('No barbers available.', 'Nessun barbiere disponibile.')}</p>}
          {barbers.map(barber => <BarberCard key={barber.id} barber={barber} slug={shop.slug} />)}
        </section>
      </div>
    </Page>
  )
}
