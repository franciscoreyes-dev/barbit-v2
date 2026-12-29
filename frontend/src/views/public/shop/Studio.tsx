import { useState } from 'react'
import { ChevronLeft, ChevronRight, Scissors } from 'lucide-react'
import { t } from '@/lib/i18n'
import { offerKey, resolveSelection, type Selection } from './selection'
import type { ShopProps } from './ShopBooking'
import ShopBooking, { photos } from './ShopBooking'
import { BookingButton, ServiceInfo, ShopName } from './controls'
import { BarberPicker, ServiceMenu } from './StudyControls'

export const studioNames = ['Dotted', 'Cobalt', 'Glass', 'Arch', 'Panorama'] as const
export type StudioDesign = typeof studioNames[number]

function Gallery({ shop, variant }: Pick<ShopProps, 'shop'> & { variant?: StudioDesign }) {
  const [index, setIndex] = useState(0)
  const photo = photos[index]
  return <div className="studio-gallery">
    <img className="studio-photo" src={photo.src} alt={photo.label} />
    {variant === 'Arch' && <div className="arch-emblem"><Scissors size={28} aria-hidden /></div>}
    <ShopName shop={shop} />
    {variant === 'Dotted' ? (
      <div className="studio-thumbs" role="group" aria-label={t('Shop photos', 'Foto del salone')}>
        {photos.map((item, i) => <button key={item.src} onClick={() => setIndex(i)} aria-pressed={i === index}>
          <img src={item.src} alt={item.label} />
        </button>)}
      </div>
    ) : (
      <div className="studio-controls">
        <button aria-label={t('Previous photo','Foto precedente')} onClick={() => setIndex((index + photos.length - 1) % photos.length)}><ChevronLeft /></button>
        <span aria-live="polite">{index + 1} / {photos.length}</span>
        <button aria-label={t('Next photo','Foto successiva')} onClick={() => setIndex((index + 1) % photos.length)}><ChevronRight /></button>
      </div>
    )}
  </div>
}

export default function Studio(props: ShopProps & { variant?: StudioDesign }) {
  if (props.variant === 'Cobalt') return <ShopBooking {...props} />
  return <Study {...props} />
}

function Study({ shop, barbers, onBook, variant }: ShopProps & { variant?: StudioDesign }) {
  const [selection, choose] = useState<Selection>({})
  const barber = resolveSelection(barbers, selection).barber ?? barbers[0]
  const services = barber.services
  const service = services.find(s => offerKey(s) === selection.offer) ?? services[0]
  const panorama = variant === 'Panorama'
  const team = <>
    <h2>{t('Choose your barber', 'Scegli il barbiere')}</h2>
    <BarberPicker barbers={barbers} current={barber}
      onPick={b => choose({ ...selection, barberId: b.id })} />
  </>
  const menu = <>
    <h2>{t('Select a service', 'Scegli il servizio')}</h2>
    <ServiceMenu services={services} selected={service}
      onPick={s => choose({ barberId: selection.barberId, offer: offerKey(s), serviceId: s.id })}
      media={panorama ? 'photo' : 'icon'} />
  </>
  const booking = <BookingButton barber={barber} service={service} onBook={onBook} />
  return <div className="studio-layout">
    <Gallery shop={shop} variant={variant} />
    {panorama ? <>
      <section>{team}</section>
      <section>{menu}</section>
      {service && <aside>
        <div aria-live="polite"><ServiceInfo service={service} /></div>
        {booking}
      </aside>}
    </> : <section>{team}{menu}{booking}</section>}
  </div>
}
