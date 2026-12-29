import { BarberAvatar } from '@/components/ui/barber-avatar'
import { useId, type ReactNode } from 'react'
import { CalendarDays, Check, MapPin } from 'lucide-react'
import type { ApiBarber, ApiBarberService, ApiShop } from '@/types'
import { t } from '@/lib/i18n'
import { price } from '../customer'
export type Book = (barber: ApiBarber, service: ApiBarberService) => void

export function ShopName({ shop }: { shop: ApiShop }) {
  const address = [shop.address, shop.city].filter(Boolean).join(', ')
  return <div className="shop-name">
    <h1>{shop.name}</h1>
    {address && <a className="shop-location" target="_blank" rel="noreferrer"
      href={'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(address)}>
      <MapPin size={17} aria-hidden />{address}
    </a>}
  </div>
}

export function Portrait({ barber }: { barber: ApiBarber }) {
  return <BarberAvatar name={barber.name} avatarUrl={barber.avatar_url} className="shop-portrait" />
}

// Native radio groups provide one tab stop per choice and arrow-key navigation.
export function ChoiceGrid<T extends { id: string }>({ label, items, selected, onPick, children }: {
  label: string
  items: T[]
  selected?: T
  onPick: (item: T) => void
  children: (item: T) => ReactNode
}) {
  const name = useId()
  return <div className="choice-grid" role="radiogroup" aria-label={label}>
    {items.map(item => <label key={item.id} className="choice-card">
      <input type="radio" name={name} value={item.id} checked={item.id === selected?.id}
        onChange={() => onPick(item)} />
      {children(item)}
      <span className="choice-indicator" aria-hidden><Check size={14} strokeWidth={3} /></span>
    </label>)}
  </div>
}

export function ServiceInfo({ service }: { service: ApiBarberService }) {
  return <>
    <span className="shop-service-name">{service.name}</span>
    <span className="shop-duration">{service.duration_minutes} min</span>
    {service.price != null && <span className="shop-price">{price(service.price)}</span>}
  </>
}

export function BookingButton({ barber, service, onBook, showPending }: {
  barber?: ApiBarber
  service?: ApiBarberService
  onBook: Book
  showPending?: boolean
}) {
  if (!showPending && (!service || !barber)) return null
  return <button className="shop-book" disabled={!barber || !service}
    onClick={() => barber && service && onBook(barber, service)}>
    <CalendarDays size={19} aria-hidden />
    {t('Choose date & time', 'Scegli data e ora')}
    {service?.price != null && <strong key={service.price} aria-live="polite">{price(service.price)}</strong>}
  </button>
}
