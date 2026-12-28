import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CalendarDays, MapPin, Search } from 'lucide-react'
import { useShopBySlug, useShopSearch } from '@/hooks/useShops'
import { Input } from '@/components/ui/input'
import { getDemo } from '@/lib/demo'
import { t } from '@/lib/i18n'
import type { ApiShop } from '@/types'
import { accent, action, Failure, Loading, Page } from './CustomerUi'
import Storefront from './Storefront'

function ShopCard({ shop }: { shop: ApiShop }) {
  return (
    <Link to={`/shop/${shop.slug}`} className="group grid overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm transition-shadow hover:shadow-md sm:grid-cols-[2fr_3fr]">
      <div className="flex items-end bg-[#f7e6cb] px-4 pt-3 max-sm:[&_svg]:max-w-60">
        <Storefront />
      </div>
      <div className="flex flex-col items-start justify-center gap-3 p-5 sm:p-8">
        {shop.city && <span className={accent}>{shop.city}</span>}
        <h2 className="text-3xl font-semibold tracking-tight text-blue-900">{shop.name}</h2>
        {shop.address && <p className="flex items-center gap-2 text-sm text-slate-600"><MapPin size={16} aria-hidden />{shop.address}</p>}
        <span className={`${action} mt-2 group-hover:bg-blue-800`}>{t('View shop', 'Vedi salone')} <ArrowRight size={17} aria-hidden /></span>
      </div>
    </Link>
  )
}

export default function HomeView() {
  const [name, setName] = useState('')
  const [city, setCity] = useState('')
  const slug = getDemo()?.slug
  const featured = useShopBySlug(slug ?? '')
  const results = useShopSearch(name.trim(), city.trim())
  const searching = name.trim().length >= 2 || city.trim().length >= 2
  const query = searching ? results : featured
  const shops = searching ? results.data : featured.data && [featured.data.shop]

  return (
    <Page wide>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <h1 className="text-4xl font-semibold tracking-tight text-blue-900 sm:text-5xl">{t('Find your barber', 'Trova il tuo barbiere')}</h1>
        <Link to="/mine" className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-blue-800 hover:underline">
          <CalendarDays size={18} aria-hidden />{t('My appointments', 'I miei appuntamenti')}
        </Link>
      </div>
      <div className="mb-6 grid gap-3 sm:grid-cols-[3fr_2fr]" role="search">
        <label className="relative">
          <Search className="absolute left-4 top-4 text-slate-500" size={18} aria-hidden />
          <span className="sr-only">{t('Shop name', 'Nome del salone')}</span>
          <Input id="search-name" type="search" className="h-13 rounded-xl pl-11 text-base"
            placeholder={t('Search by shop name', 'Cerca per nome')} value={name} onChange={e => setName(e.target.value)} />
        </label>
        <label className="relative">
          <MapPin className="absolute left-4 top-4 text-slate-500" size={18} aria-hidden />
          <span className="sr-only">{t('City', 'Città')}</span>
          <Input id="search-city" type="search" className="h-13 rounded-xl pl-11 text-base"
            placeholder={t('City', 'Città')} value={city} onChange={e => setCity(e.target.value)} />
        </label>
      </div>
      <div className="space-y-4" aria-live="polite">
        {!searching && (!slug || name || city) && (
          <p className="text-sm text-slate-600">{t('Enter at least two letters to search.', 'Inserisci almeno due lettere per cercare.')}</p>
        )}
        {query.isLoading && <Loading />}
        {query.isError && <Failure retry={() => query.refetch()}>{t('Could not load shops.', 'Impossibile caricare i saloni.')}</Failure>}
        {shops?.length === 0 && <p className="text-slate-600">{t('No shops found. Try another name or city.', 'Nessun salone trovato. Prova con un altro nome o città.')}</p>}
        {shops?.map(shop => <ShopCard key={shop.id} shop={shop} />)}
      </div>
    </Page>
  )
}
