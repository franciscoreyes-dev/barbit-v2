import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CalendarDays, MapPin, Search } from 'lucide-react'
import { useShopBySlug, useShopSearch } from '@/hooks/useShops'
import { Input } from '@/components/ui/input'
import { getDemo } from '@/lib/demo'
import { t } from '@/lib/i18n'
import type { ApiShop } from '@/types'
import { Failure, Loading } from './CustomerUi'
import { PhotoSplit } from '@/components/layout/PhotoSplit'
import chairs from './shop/photos/chairs.webp'
import shave from './shop/photos/shave.webp'

function ShopCard({ shop }: { shop: ApiShop }) {
  return (
    <Link to={`/shop/${shop.slug}`} className="group flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 transition-colors hover:border-blue-600 sm:p-5">
      {shop.id === getDemo()?.shopId && <span className="grain-photo size-16 shrink-0 rounded-xl sm:size-20">
        <img src={chairs} alt="" className="grayscale" />
      </span>}
      <div className="min-w-0 flex-1">
        <h2 className="text-xl font-semibold">{shop.name}</h2>
        {(shop.address || shop.city) && <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-600">
          <MapPin size={15} aria-hidden />{[shop.address, shop.city].filter(Boolean).join(', ')}
        </p>}
      </div>
      <span className="cobalt-action grid size-11 shrink-0 place-items-center rounded-xl bg-blue-600 text-white group-hover:bg-blue-700">
        <span className="sr-only">{t('View shop', 'Vedi salone')}</span><ArrowRight size={19} aria-hidden />
      </span>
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
    <PhotoSplit title={t('Find your barber', 'Trova il tuo barbiere')} photo={shave}>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h1 className="section-title">{t('Explore shops', 'Cerca saloni')}</h1>
        <Link to="/mine" className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-blue-700 hover:underline">
          <CalendarDays size={18} aria-hidden />{t('My appointments', 'I miei appuntamenti')}
        </Link>
      </div>
      <div className="mb-6 grid gap-3 min-[440px]:grid-cols-[3fr_2fr]" role="search">
        <label className="relative">
          <Search className="absolute left-4 top-4 text-slate-500" size={18} aria-hidden />
          <span className="sr-only">{t('Shop name', 'Nome del salone')}</span>
          <Input id="search-name" type="search" className="h-13 rounded-xl pl-11 text-base"
            placeholder={t('Shop name', 'Nome del salone')} value={name} onChange={e => setName(e.target.value)} />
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
    </PhotoSplit>
  )
}
