import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { useShopBySlug } from '@/hooks/useShops'
import { getDemo, saveCustomer, type DemoSession } from '@/lib/demo'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import api from '@/lib/api'
import { t } from '@/lib/i18n'
import { BackLink, explore, Failure, Loading, Page, title } from './CustomerUi'
import { bookingUrl } from './customer'
import ShopBooking from './shop/ShopBooking'

export default function ShopView() {
  const { slug = '' } = useParams()
  const navigate = useNavigate()
  const client = useQueryClient()
  const booking = useMutation({
    mutationFn: async ({ shopId, barberId }: { shopId: string, barberId: string, url: string }) => {
      const current = getDemo()
      if (!current || current.barberId === barberId) return
      const { data } = await api.post<DemoSession>('/demo/session', { role: 'customer', shopId, barberId })
      if (current.sessionId !== getDemo()?.sessionId || getDemo()?.role !== 'customer') throw new Error('Session changed')
      sessionStorage.setItem('demo', JSON.stringify(data))
      saveCustomer(data.token)
      client.clear()
    },
    onSuccess: (_, input) => navigate(input.url),
  })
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
    {booking.isError && <p role="alert">{t('Could not select this shop. Try again.', 'Selezione del salone non riuscita. Riprova.')}</p>}
    <ShopBooking key={shop.id} shop={shop} barbers={barbers}
      backLink={<Link className="gallery-back" to={explore} aria-label={t('All shops', 'Saloni')}><ArrowLeft size={19} /></Link>}
      onBook={(barber, service) => !booking.isPending && booking.mutate({
        shopId: shop.id, barberId: barber.id,
        url: bookingUrl(barber.id, shop.slug) + '&service=' + encodeURIComponent(service.id),
      })} />
  </main>
}
