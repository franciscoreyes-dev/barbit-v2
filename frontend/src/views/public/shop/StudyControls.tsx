// Alternative controls for the offline design comparison only.
import { Check, ChevronRight } from 'lucide-react'
import type { ApiBarber, ApiBarberService } from '@/types'
import { t } from '@/lib/i18n'
import { ToolIcon } from '@/components/icons/ToolIcon'
import { Portrait, ServiceInfo } from './controls'
import cut from './photos/cut.webp'
import fade from './photos/fade.webp'
import beard from './photos/beard.webp'
import combo from './photos/combo.webp'
import tools from './photos/tools.webp'

export function BarberPicker({ barbers, current, onPick }: {
  barbers: ApiBarber[]
  current?: ApiBarber
  onPick: (barber: ApiBarber) => void
}) {
  const label = t('Choose your barber', 'Scegli il barbiere')
  return <div className="shop-team" role="group" aria-label={label}>
    {barbers.map(barber => <button key={barber.id} aria-pressed={barber === current} onClick={() => onPick(barber)}>
      <Portrait barber={barber} />{barber.name}
      <Check className="shop-tick" size={17} aria-hidden />
    </button>)}
  </div>
}

export function servicePhoto(name: string) {
  switch (name) {
    case 'Classic Cut': return cut
    case 'Signature Fade': return fade
    case 'Rituale Barba': return beard
    case 'Cut & Shave': return combo
    default: return tools
  }
}

export function ServiceMenu({ services, selected, onPick, media, direct = false }: {
  services: ApiBarberService[]
  selected?: ApiBarberService
  onPick: (service: ApiBarberService) => void
  media?: 'icon' | 'photo'
  direct?: boolean
}) {
  if (!services.length) return <p role="status">{t('No services available.', 'Nessun servizio disponibile.')}</p>
  const label = t('Choose a service', 'Scegli il servizio')
  return <div className="shop-menu" role="group" aria-label={label}>
    {services.map(service => <button key={service.id} onClick={() => onPick(service)}
      aria-pressed={direct ? undefined : service === selected}>
      {media === 'icon' && <span className="shop-tool"><ToolIcon name={service.name} icon={service.icon} /></span>}
      {media === 'photo' && <img alt="" src={servicePhoto(service.name)} />}
      <ServiceInfo service={service} />
      {direct ? <ChevronRight className="shop-next" size={18} aria-hidden /> :
        <span className="shop-radio" aria-hidden><Check size={14} strokeWidth={3} /></span>}
    </button>)}
  </div>
}
