import { BookingBar } from '@/components/layout/MobileDock'
import { MotionPanel } from '@/components/ui/motion-panel'
import { useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { isDemo } from '@/lib/demo'
import { t } from '@/lib/i18n'
import { offerKey, readSelection, resolveSelection, type Selection } from './selection'
import type { ApiShop, ApiBarber } from '@/types'
import { ToolIcon } from '@/components/icons/ToolIcon'
import { BookingButton, ChoiceGrid, Portrait, ServiceInfo, ShopName, type Book } from './controls'
import chairs from './photos/chairs.webp'
import tools from './photos/tools.webp'
import shave from './photos/shave.webp'

export interface ShopProps {
  shop: ApiShop
  barbers: ApiBarber[]
  onBook: Book
  backLink?: ReactNode
}

const galleryImages = [
  { src: chairs, label: t('Barber chairs', 'Poltrone da barbiere') },
  { src: shave, label: t('Hot towel shave', 'Rasatura con panno caldo') },
  { src: tools, label: t('Barber tools', 'Strumenti da barbiere') },
]

// Real shops have no gallery field yet. Use generic photography there.
export const photos = isDemo ? galleryImages : galleryImages.slice(1)

function Gallery({ shop, backLink }: Pick<ShopProps, 'shop' | 'backLink'>) {
  const [index, setIndex] = useState(0)
  return <div className="studio-gallery">
    {photos.map((item, i) =>
      <img key={item.src} className="studio-photo" src={item.src} alt={item.label} aria-hidden={i !== index} />
    )}
    {backLink}
    <ShopName shop={shop} />
    <div className="studio-controls">
      <button aria-label={t('Previous photo','Foto precedente')} onClick={() => setIndex((index + photos.length - 1) % photos.length)}><ChevronLeft /></button>
      <span aria-live="polite">{index + 1} / {photos.length}</span>
      <button aria-label={t('Next photo','Foto successiva')} onClick={() => setIndex((index + 1) % photos.length)}><ChevronRight /></button>
    </div>
  </div>
}

export default function ShopBooking({ shop, barbers, onBook, backLink }: ShopProps) {
  const storageKey = 'barbit:shop-choice:' + shop.id
  const [selection, setSelection] = useState<Selection>(() => readSelection(storageKey))
  function choose(next: Selection) {
    setSelection(next)
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(next))
    } catch {
      // The form still works when browser storage is unavailable.
    }
  }

  const { barber, services, service } = resolveSelection(barbers, selection)
  const teamLabel = t('Choose your barber', 'Scegli il barbiere')
  const serviceLabel = t('Select a service', 'Scegli il servizio')
  return <div className="studio-layout photo-split">
    <Gallery shop={shop} backLink={backLink} />
    <section>
      <h2>{teamLabel}</h2>
      <ChoiceGrid label={teamLabel} items={barbers} selected={barber}
        onPick={b => choose({ ...selection, barberId: b.id })}>
        {b => <><Portrait barber={b} /><span className="choice-name">{b.name}</span></>}
      </ChoiceGrid>
      <h2>{serviceLabel}</h2>
      <MotionPanel position={barbers.findIndex(item => item.id === barber?.id)}>
        {selection.offer && !service && services.length > 0 && <p role="status" className="choice-notice">
          {t('That option is unavailable. Choose another service or barber.',
            'Questa opzione non è disponibile. Scegli un altro servizio o barbiere.')}
        </p>}
        {services.length ? <ChoiceGrid label={serviceLabel} items={services} selected={service}
          onPick={s => choose({ barberId: selection.barberId, offer: offerKey(s), serviceId: s.id })}>
          {s => <>
            <span className="shop-tool"><ToolIcon name={s.name} icon={s.icon} /></span>
            <ServiceInfo service={s} />
          </>}
        </ChoiceGrid> : <p role="status">{t('No services available.', 'Nessun servizio disponibile.')}</p>}
      </MotionPanel>
      <BookingBar>
        <BookingButton barber={barber} service={service} onBook={onBook} showPending />
      </BookingBar>
    </section>
  </div>
}
