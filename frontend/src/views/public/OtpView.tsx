import { BookingBar } from '@/components/layout/MobileDock'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { ArrowLeft, Check, Inbox } from 'lucide-react'
import { useInbox } from '@/hooks/useInbox'
import { ActionButton } from '@/components/ui/action-button'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useCreateAppointment } from '@/hooks/useAppointments'
import api from '@/lib/api'
import { getDemo, isDemo, saveCustomer, selectedDay } from '@/lib/demo'
import { shopDay, t } from '@/lib/i18n'
import { bookingUrl, type Booking, type Draft } from './customer'
import { action, BackLink, explore, Failure, Loading, Page, Summary, title } from './CustomerUi'
import TimePicker from './TimePicker'

export default function OtpView() {
  const { barberId = '' } = useParams()
  const [params] = useSearchParams()
  const { state, key } = useLocation()
  const demo = getDemo()
  const receipt = state?.receipt as Booking | undefined
  const draft = state?.draft as Draft | undefined
  const details = receipt ?? draft
  if (!details || details.barberId !== barberId || (isDemo && details.shopId !== demo?.shopId)) {
    return <Navigate replace to={bookingUrl(barberId, demo?.slug ?? params.get('shop') ?? '')} />
  }

  if (receipt) return (
    <Page>
      <div className="space-y-5">
        <div className="mx-auto grid size-16 place-items-center rounded-full bg-blue-600 text-white"><Check size={32} aria-hidden /></div>
        <h1 className={`${title} text-center`}>{t('Booking confirmed!', 'Prenotazione confermata!')}</h1>
        <Summary booking={receipt} />
        <Link to="/mine" className={`${action} w-full`}>{t('My appointments', 'I miei appuntamenti')}</Link>
        <Link className="block min-h-11 text-center text-sm font-semibold text-blue-800 hover:underline" to={explore}>
          {t('Find a barber', 'Trova un barbiere')}
        </Link>
      </div>
    </Page>
  )
  return draft && <Verify key={key} draft={draft} />
}

function Verify({ draft }: { draft: Draft }) {
  const [code, setCode] = useState('')
  const checking = useRef(false)
  const demo = getDemo()
  const inbox = useInbox(demo?.sessionId)
  const localCode = inbox.data?.find(item => item.kind === 'otp')?.code
  const verify = useMutation({
    mutationFn: () => api.post<{ token: string }>('/auth/otp/verify', {
      phone: draft.phone, code, shopId: draft.shopId, name: draft.customerName,
    }).then(response => response.data.token),
  })
  const booking = useBooking(draft, verify.data ?? null)
  const resend = useMutation({
    mutationFn: () => api.post('/auth/otp/send', { phone: draft.phone, shopId: draft.shopId }),
    onSuccess: () => {
      verify.reset()
      setCode('')
      if (demo) return inbox.refetch()
    },
  })
  if (verify.data) return <VerifiedBooking draft={draft} booking={booking} />

  return (
    <Page>
      <Link to={bookingUrl(draft.barberId, draft.slug)} state={{ draft }} replace
        className="mb-4 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-slate-600">
        <ArrowLeft size={17} aria-hidden />{t('Change time', 'Cambia orario')}
      </Link>
      <h1 className={title}>{t('Verify your number', 'Verifica il numero')}</h1>
      <form id="verify-booking" className="mt-5 space-y-5" onSubmit={event => {
        event.preventDefault()
        if (code.length !== 6 || checking.current || resend.isPending) return
        checking.current = true
        verify.mutate(undefined, {
          onSuccess: saveCustomer,
          onError: () => { checking.current = false },
        })
      }}>
        {demo ? (
          <section aria-live="polite">
            {inbox.isPending || resend.isPending || (inbox.isFetching && !localCode) ? <Loading /> : !localCode || inbox.isError ? (
              <Failure retry={() => inbox.refetch()}>{t('Could not read the demo code.', 'Codice demo non disponibile.')}</Failure>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-blue-50 p-4 text-blue-900">
                <div>
                  <p className="flex items-center gap-2 text-sm font-semibold"><Inbox size={16} aria-hidden />{t('Demo inbox', 'Posta demo')}</p>
                  <strong className="text-2xl tabular-nums tracking-[.15em]">{localCode}</strong>
                </div>
                <Button variant="outline" type="button" className="min-h-11 rounded-xl" disabled={verify.isPending}
                  onClick={() => { verify.reset(); setCode(localCode) }}>
                  <span key={String(code === localCode)} className="action-content selection-value">
                    {code === localCode ? <><Check size={16} aria-hidden />{t('Code entered', 'Codice inserito')}</> : t('Use code', 'Usa codice')}
                  </span>
                </Button>
              </div>
            )}
          </section>
        ) : <p className="text-slate-600">{t('We sent a code to', 'Codice inviato al')} {draft.phone}</p>}
        <label className="block text-sm font-semibold">{t('6-digit code', 'Codice a 6 cifre')}
          <Input id="otp" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required
            className="mt-2 h-16 rounded-xl text-center text-2xl font-semibold tracking-[.3em]" value={code}
            disabled={verify.isPending} aria-invalid={verify.isError}
            onChange={event => { verify.reset(); setCode(event.target.value.replace(/\D/g, '')) }} />
        </label>
        {verify.isError && <Failure>{isAxiosError(verify.error) && verify.error.response && verify.error.response.status < 500
          ? t('Incorrect or expired code. Check it or request a new one.', 'Codice errato o scaduto. Controllalo o richiedine uno nuovo.')
          : t('Verification failed. Try again.', 'Verifica non riuscita. Riprova.')}</Failure>}
        <BookingBar>
          <ActionButton type="submit" form="verify-booking" size="lg" className="w-full" mutation={verify} disabled={code.length !== 6 || resend.isPending}
            pendingLabel={t('Verifying…', 'Verifica…')}>
            {t('Confirm booking', 'Conferma prenotazione')}
          </ActionButton>
        </BookingBar>
        {resend.isError && <Failure>{t('Could not send another code.', 'Invio del nuovo codice non riuscito.')}</Failure>}
        <ActionButton type="button" className="w-full" variant="ghost" disabled={verify.isPending}
          mutation={resend} pendingLabel={t('Sending…', 'Invio…')} successLabel={t('Code sent', 'Codice inviato')}
          onClick={() => resend.mutate()}>{t('Resend code', 'Invia di nuovo il codice')}</ActionButton>
        <Summary booking={draft} />
      </form>
    </Page>
  )
}

function useBooking(draft: Draft, token: string | null) {
  const navigate = useNavigate()
  const { barberId, service, timezone } = draft
  const [day, setDay] = useState(() => shopDay(timezone, new Date(draft.startTime)))
  const [startTime, setStartTime] = useState(draft.startTime)
  const [taken, setTaken] = useState('')
  const { mutate, isPending, isSuccess, isIdle, reset, isError } = useCreateAppointment(token)
  const submitting = useRef(false)

  const book = useCallback(() => {
    if (submitting.current || !startTime) return
    submitting.current = true
    mutate({ barberId, serviceId: service.id, startTime }, {
      onSuccess: appointment => {
        selectedDay(shopDay(timezone, new Date(appointment.start_time)))
        const receipt: Booking = {
          barberId, service, timezone, startTime: appointment.start_time, barberName: draft.barberName,
          shopId: draft.shopId, shopName: draft.shopName, slug: draft.slug,
        }
        navigate(bookingUrl(barberId, draft.slug, true), { replace: true, state: { receipt } })
      },
      onError: error => {
        submitting.current = false
        if (isAxiosError(error) && error.response?.status === 409) {
          setTaken(startTime)
          setStartTime('')
        }
      },
    })
  }, [barberId, draft, mutate, navigate, service, startTime, timezone])

  // Wait for the mutation hook to receive the new customer token. Only the
  // original submission is automatic; retries always require another click.
  const dispatched = useRef(false)
  useEffect(() => {
    if (token && !dispatched.current) {
      dispatched.current = true
      book()
    }
  }, [book, token])

  return { day, setDay, startTime, setStartTime, taken, book, reset, isError, busy: (isIdle && !taken) || isPending || isSuccess }
}

function VerifiedBooking({ draft, booking }: { draft: Draft; booking: ReturnType<typeof useBooking> }) {
  const { barberId, service } = draft
  const { day, setDay, startTime, setStartTime, taken, book, reset, isError, busy } = booking

  if (!startTime) return (
    <Page>
      <BackLink to={bookingUrl(barberId, draft.slug)}>{t('Change service', 'Cambia servizio')}</BackLink>
      <h1 className={title}>{t('Choose another time', 'Scegli un altro orario')}</h1>
      <p className="my-4">{service.name} · {draft.barberName}</p>
      <div className="mb-5">
        <Failure>{t('That time was just booked. Your number is still verified.', 'Questo orario è appena stato prenotato. Il tuo numero è già verificato.')}</Failure>
      </div>
      <TimePicker booking={draft} day={day} onDay={setDay} taken={taken} onContinue={value => { reset(); setStartTime(value) }} />
    </Page>
  )

  return (
    <Page>
      <div className="space-y-5">
        <h1 className={title}>{t('Review your booking', 'Riepilogo')}</h1>
        <Summary booking={{ ...draft, startTime }} />
        {isError && <Failure>{t('Booking failed. Check your appointments before trying again.', 'Prenotazione non riuscita. Controlla i tuoi appuntamenti prima di riprovare.')}</Failure>}
        <BookingBar>
          <Button className="w-full" size="lg" disabled={busy} onClick={book} aria-live="polite">
            {busy ? t('Booking…', 'Prenotazione in corso…') : t('Confirm booking', 'Conferma prenotazione')}
          </Button>
        </BookingBar>
        {!busy && <Link className="block min-h-11 text-center text-sm font-semibold text-blue-800" to="/mine">{t('My appointments', 'I miei appuntamenti')}</Link>}
      </div>
    </Page>
  )
}
