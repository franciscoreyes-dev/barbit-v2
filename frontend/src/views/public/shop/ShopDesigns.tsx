import wordmark from '@/barbit.svg'
import { DotField } from '@/components/ui/dot-field'
import { useState, type ReactNode } from 'react'
import { ArrowLeft, ChevronDown, Scissors } from 'lucide-react'
import type { ShopProps } from './ShopBooking'
import { offerKey, shopMenu } from './selection'
import { t } from '@/lib/i18n'
import Storefront from '../Storefront'
import { BarberPicker, ServiceMenu } from './StudyControls'
import { BookingButton, Portrait, ServiceInfo, ShopName } from './controls'
import Studio, { studioNames, type StudioDesign } from './Studio'
import shave from './photos/shave.webp'
import '@fontsource-variable/archivo'
import '@fontsource-variable/geist'
import '@fontsource/barlow-condensed/latin-700.css'
import './shop.css'
import './studio.css'
import '@/styles/cobalt.css'
import './cobalt.css'

function Ticket({ shop, barbers, onBook }: ShopProps) {
  const [offer, setOffer] = useState('')
  const [person, setPerson] = useState('')
  const menu = shopMenu(barbers)
  const selected = menu.find(s => offerKey(s) === offer) ?? menu[0]
  const available = barbers.filter(b => b.services.some(s => offerKey(s) === offerKey(selected)))
  const barber = available.find(b => b.id === person) ?? available[0]
  const service = barber?.services.find(s => offerKey(s) === offerKey(selected))
  return <div className="ticket-layout">
    <ShopName shop={shop} />
    <div className="ticket-columns">
      <section>
        <h2>{t('Choose a service', 'Scegli il servizio')}</h2>
        <ServiceMenu services={menu} selected={selected} onPick={s => setOffer(offerKey(s))} media="photo" />
      </section>
      {barber && service && <aside>
        <h2>{t('Your visit', 'La tua visita')}</h2>
        <div className="ticket-stub" aria-live="polite"><ServiceInfo service={service} /></div>
        <h3>{t('Choose your barber', 'Scegli il barbiere')}</h3>
        <BarberPicker barbers={available} current={barber} onPick={b => setPerson(b.id)} />
        <BookingButton service={service} barber={barber} onBook={onBook} />
      </aside>}
    </div>
  </div>
}

function Club({ shop, barbers, onBook }: ShopProps) {
  return <>
    <div className="club-banner">
      <img src={shave} alt="" />
      <div className="club-emblem"><Scissors size={28} strokeWidth={1.4} aria-hidden /></div>
      <ShopName shop={shop} />
    </div>
    <div className="club-columns">
      {barbers.map(barber => <section key={barber.id}>
        <h2><Portrait barber={barber} />{barber.name}</h2>
        <ServiceMenu services={barber.services} direct onPick={s => onBook(barber, s)} />
      </section>)}
    </div>
  </>
}

function Bottega({ shop, barbers, onBook }: ShopProps) {
  const [expanded, setExpanded] = useState(barbers[0].id)
  return <div className="bottega-layout">
    <div className="bottega-sign">
      <ShopName shop={shop} />
      <Storefront />
    </div>
    <section>
      <h2>{t('Pick your barber', 'Scegli il barbiere')}</h2>
      {barbers.map(barber => <article key={barber.id}>
        <h3><button aria-expanded={barber.id === expanded}
          onClick={() => setExpanded(barber.id === expanded ? '' : barber.id)}>
          <Portrait barber={barber} />{barber.name}<ChevronDown aria-hidden />
        </button></h3>
        {expanded === barber.id && <ServiceMenu services={barber.services} direct media="icon" onPick={s => onBook(barber, s)} />}
      </article>)}
    </section>
  </div>
}

function Lookbook({ shop, barbers, onBook }: ShopProps) {
  const [person, setPerson] = useState('')
  const barber = barbers.find(b => b.id === person) ?? barbers[0]
  return <div className="lookbook-layout">
    <div className="lookbook-top">
      <ShopName shop={shop} />
      <section>
        <h2>{t('Barber', 'Barbiere')}</h2>
        <BarberPicker barbers={barbers} current={barber} onPick={b => setPerson(b.id)} />
      </section>
    </div>
    <h2>{t('Choose a service', 'Scegli il servizio')}</h2>
    <ServiceMenu services={barber.services} direct media="photo" onPick={s => onBook(barber, s)} />
  </div>
}

const designs = { Studio, Ticket, Club, Bottega, Lookbook }
type Design = keyof typeof designs | StudioDesign
const designNames = Object.keys(designs) as (keyof typeof designs)[]

export default function ShopDesigns({ design: requested, onDesign, shop, barbers, onBook, back, tools }: ShopProps & {
  design: string
  onDesign?: (design: Design) => void
  back?: () => void
  tools?: ReactNode
}) {
  const matches = (name: string) => name.toLowerCase() === requested.toLowerCase()
  const studio = studioNames.find(matches)
  const original = designNames.find(matches) ?? 'Studio'
  const design = studio ?? original
  const Layout = designs[original]
  const options = studio ? studioNames : designNames
  const team = barbers.filter(b => b.is_active).map(b => ({
    ...b,
    services: b.services.filter(s => s.is_active),
  }))
  return <main className="shop-study" data-design={design}>
    <header className="shop-toolbar">
      {back ? <button className="shop-back" onClick={back}><ArrowLeft size={18} />{t('All shops', 'Saloni')}</button> :
        <picture><source media="(max-width: 560px)" srcSet="/mark.svg" /><img className="shop-brand" src={wordmark} alt="Barbit" /></picture>}
      {onDesign && <nav aria-label={t('Compare designs', 'Confronta i design')}>
        {options.map((name, i) => <button key={name} onClick={() => onDesign(name)}
          aria-label={name} aria-pressed={name === design}><span>{i + 1}</span> <b>{name}</b></button>)}
      </nav>}
      {tools}
    </header>
    {design === 'Cobalt' && <DotField />}
    {team.length ? <Layout key={shop.id} variant={studio} shop={shop} barbers={team} onBook={onBook} /> :
      <div className="shop-empty"><ShopName shop={shop} /><p>{t('No barbers available.', 'Nessun barbiere disponibile.')}</p></div>}
  </main>
}
