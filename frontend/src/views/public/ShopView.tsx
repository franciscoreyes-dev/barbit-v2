import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { useShopBySlug } from '@/hooks/useShops'
import { getDemo } from '@/lib/demo'
import { t } from '@/lib/i18n'
import { BackLink, explore, Failure, Loading, Page, title } from './CustomerUi'
import { bookingUrl } from './customer'
import ShopBooking from './shop/ShopBooking'

export default function ShopView() {
  const { slug = '' } = useParams()
  const navigate = useNavigate()
  const { data, isLoading, refetch } = useShopBySlug(slug)
  if (isLoading) return <Page><Loading /></Page>
  if (!data?.shop || !Array.isArray(data.barbers)) return (
    <Page><BackLink /><Failure retry={() => refetch()}>{t('Shop unavailable.', 'Salone non disponibile.')}</Failure></Page>
  )

  const { shop } = data
  const first = getDemo()?.barberId
  const barbers = data.barbers.filter(b => b.is_active)
    .map(b => ({ ...b, services: b.services.filter(s => s.is_active) }))
    .sort((a, b) => Number(b.id === first) - Number(a.id === first))

  if (!barbers.length) return <Page>
    <BackLink />
    <h1 className={title}>{shop.name}</h1>
    <p className="mt-4 text-slate-600">{t('No barbers available.', 'Nessun barbiere disponibile.')}</p>
  </Page>

  return <main>
    <ShopBooking key={shop.id} shop={shop} barbers={barbers}
      backLink={<Link className="gallery-back" to={explore} aria-label={t('All shops', 'Saloni')}><ArrowLeft size={19} /></Link>}
      onBook={(barber, service) => navigate(bookingUrl(barber.id, shop.slug) + '&service=' + encodeURIComponent(service.id))} />
  </main>
}
