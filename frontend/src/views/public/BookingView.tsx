import { BookingBar } from '@/components/layout/MobileDock'
import { usePanelMotion } from '@/components/ui/motion-panel'
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { inboxKey } from '@/hooks/useInbox'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, MessageSquareText } from 'lucide-react'
import { useShopBySlug } from '@/hooks/useShops'
import { useBarberServices } from '@/hooks/useServices'
import { ActionButton } from '@/components/ui/action-button'
import { Input } from '@/components/ui/input'
import api from '@/lib/api'
import { getDemo, isDemo } from '@/lib/demo'
import { shopDay, t } from '@/lib/i18n'
import type { ApiBarber, ApiShop } from '@/types'
import { bookingUrl, calendarDay, contactNumber, price, type Booking, type Draft } from './customer'
import { accent, BackLink, card, Failure, Loading, Page, Summary, title } from './CustomerUi'
import { ToolIcon } from '@/components/icons/ToolIcon'
import TimePicker from './TimePicker'

export default function BookingView() {
  const { barberId = '' } = useParams()
  const [params] = useSearchParams()
  const demo = getDemo()
  const requested = params.get('shop') ?? ''
  const slug = demo?.slug ?? (/^[a-z0-9-]+$/i.test(requested) ? requested : '')
  const { data, isLoading, isError, refetch } = useShopBySlug(slug)
  const barber = data?.barbers?.find(b => b.id === barberId && b.is_active)
  const draft = useLocation().state?.draft as Draft | undefined
  if (isLoading) return <Page><Loading /></Page>
  if (!data || !barber || (isDemo && !demo)) return (
    <Page>
      <BackLink />
      <Failure retry={isError ? () => refetch() : undefined}>
        {t('Choose a barber from the shop to start a booking.', 'Scegli un barbiere dal salone per prenotare.')}
      </Failure>
    </Page>
  )
  return (
    <BookingForm key={barberId} shop={data.shop} barber={barber}
      draft={draft?.barberId === barberId && draft.shopId === data.shop.id ? draft : undefined} />
  )
}

function BookingForm({ shop, barber, draft }: { shop: ApiShop; barber: ApiBarber; draft?: Draft }) {
  const [params, setParams] = useSearchParams()
  const { timezone } = shop
  const today = shopDay(timezone)
  const serviceId = params.get('service') ?? draft?.service.id
  const [day, setDay] = useState(() => draft ? shopDay(timezone, new Date(draft.startTime)) : calendarDay(today, isDemo ? 1 : 0))
  const [slot, setSlot] = useState('')
  const services = useBarberServices(barber.id)
  const active = services.data?.filter(service => service.is_active)
  const service = active?.find(service => service.id === serviceId)
  const step = !service ? 1 : !slot ? 2 : 3
  const heading = usePanelMotion<HTMLHeadingElement>(step, services.isLoading)
  useEffect(() => { heading.current?.focus() }, [step, heading])

  function setServiceId(id: string) {
    const next = new URLSearchParams(params)
    if (id || draft) next.set('service', id)
    else next.delete('service')
    setParams(next, { replace: true, state: draft ? { draft } : null })
  }

  function goBack() {
    setSlot('')
    if (step === 2) setServiceId('')
  }

  return (
    <Page>
      {step === 1 ? <BackLink to={`/shop/${shop.slug}`}>{shop.name}</BackLink> : (
        <button onClick={goBack} className="mb-4 flex min-h-11 items-center gap-2 text-sm font-semibold text-slate-600 hover:text-blue-800">
          <ArrowLeft size={17} aria-hidden />{step === 2 ? t('Change service', 'Cambia servizio') : t('Change time', 'Cambia orario')}
        </button>
      )}
      <p className={accent}>{t('Step', 'Passaggio')} {step} / 3 · {barber.name}</p>
      <h1 className={`${title} mb-5 mt-2`} tabIndex={-1} ref={heading}>
        {step === 1 ? t('Choose a service', 'Scegli il servizio')
          : step === 2 ? t('Choose a date and time', 'Scegli data e orario')
          : t('Review your booking', 'Riepilogo')}
      </h1>
      {services.isLoading && <Loading />}
      {services.isError && <Failure retry={() => services.refetch()}>{t('Could not load services.', 'Impossibile caricare i servizi.')}</Failure>}
      {active?.length === 0 && <p>{t('No services available.', 'Nessun servizio disponibile.')}</p>}
      {!service ? (
        <div className="space-y-3">
          {active?.map(item => (
            <button key={item.id} onClick={() => { setSlot(''); setServiceId(item.id) }}
              className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-blue-600 hover:bg-blue-50 sm:p-5">
              <span className="text-slate-500"><ToolIcon name={item.name} icon={item.icon} /></span>
              <span className="flex-1 text-lg font-semibold">{item.name}
                <span className="mt-1 block text-sm font-normal text-slate-600">{item.duration_minutes} {t('minutes', 'minuti')}</span>
              </span>
              {item.price != null && <strong className="whitespace-nowrap text-slate-900">{price(item.price)}</strong>}
            </button>
          ))}
        </div>
      ) : !slot ? (
        <>
          <p className="mb-5 text-slate-600">{service.name} · {service.duration_minutes} min{service.price != null && ` · ${price(service.price)}`}</p>
          <TimePicker key={service.id} booking={{ barberId: barber.id, service, timezone }} day={day} onDay={setDay} onContinue={setSlot} />
        </>
      ) : (
        <Review draft={draft} booking={{
          shopId: shop.id, shopName: shop.name, slug: shop.slug, timezone,
          barberId: barber.id, barberName: barber.name, service, startTime: slot,
        }} />
      )}
    </Page>
  )
}

function Review({ booking, draft }: { booking: Booking; draft?: Draft }) {
  const client = useQueryClient()
  const navigate = useNavigate()
  const demo = getDemo()
  const [name, setName] = useState(draft?.customerName ?? '')
  const [number, setNumber] = useState(draft?.phone ?? '')
  const [invalid, setInvalid] = useState(false)
  const sending = useRef(false)
  const send = useMutation({
    mutationFn: (details: Draft) => api.post('/auth/otp/send', { phone: details.phone, shopId: details.shopId }),
  })

  function requestCode() {
    if (sending.current) return
    const phone = demo?.phone ?? contactNumber(number)
    if (!phone) { setInvalid(true); return }
    const details = { ...booking, phone, customerName: demo?.name ?? (name.trim() || undefined) }
    sending.current = true
    send.mutate(details, {
      onSuccess: async () => {
        if (demo) await client.invalidateQueries({ queryKey: inboxKey })
        navigate(bookingUrl(booking.barberId, booking.slug, true), { state: { draft: details } })
      },
      onError: () => { sending.current = false },
    })
  }

  return (
    <form id="review-booking" className="space-y-5" onSubmit={event => { event.preventDefault(); requestCode() }}>
      <Summary booking={booking} />
      {demo ? (
        <p className="flex items-center gap-3 rounded-xl bg-blue-50 p-4 text-sm text-blue-900">
          <MessageSquareText size={22} className="shrink-0" aria-hidden />
          {t('We’ll send the code to your demo inbox. No phone number needed.', 'Invieremo il codice alla posta della demo. Non serve il tuo numero di telefono.')}
        </p>
      ) : (
        <div className={`${card} space-y-4`}>
          <label className="block text-sm font-semibold">{t('Your name (optional)', 'Il tuo nome (facoltativo)')}
            <Input id="customer-name" className="mt-2 h-12 text-base" autoComplete="name" value={name} onChange={e => setName(e.target.value)} />
          </label>
          <label className="block text-sm font-semibold">{t('Phone number', 'Numero di telefono')}
            <Input id="phone" className="mt-2 h-12 text-base" type="tel" autoComplete="tel" required placeholder={t('+39 333 123 4567', '+39 333 123 4567')}
              value={number} aria-invalid={invalid} aria-describedby={invalid ? 'phone-error' : undefined}
              onChange={e => { setInvalid(false); setNumber(e.target.value) }} />
          </label>
          {invalid && <p id="phone-error" role="alert" className="text-sm text-red-700">{t('Enter a valid phone number.', 'Inserisci un numero di telefono valido.')}</p>}
        </div>
      )}
      {send.isError && <Failure>{t('Could not send the code. Try again.', 'Invio del codice non riuscito. Riprova.')}</Failure>}
      <BookingBar>
        <ActionButton type="submit" form="review-booking" size="lg" className="w-full" mutation={send}
          pendingLabel={t('Sending…', 'Invio…')} successLabel={t('Code sent', 'Codice inviato')}>
          {demo ? t('Send demo code', 'Invia codice demo') : t('Send code by SMS', 'Ricevi codice via SMS')}
        </ActionButton>
      </BookingBar>
    </form>
  )
}
