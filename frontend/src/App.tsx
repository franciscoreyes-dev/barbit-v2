import { isAxiosError } from 'axios'
import { useRef, useState } from 'react'
import { Link, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowUpRight, CalendarCheck, ChartNoAxesCombined, Globe, Inbox, RotateCcw, Scissors, X } from 'lucide-react'
import api from '@/lib/api'
import { getDemo, saveCustomer, type DemoSession, type InboxItem, type Role } from '@/lib/demo'
import { saveStaff, logout } from '@/lib/auth'
import { t, lang } from '@/lib/i18n'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'

const roles = [
  { role: 'customer', title: t('Customer', 'Cliente'), icon: CalendarCheck, path: '/explore',
    detail: t('Pick a service and book a time.', 'Scegli un servizio e prenota.') },
  { role: 'barber', title: t('Barber','Barbiere'), icon: Scissors, path: '/barber/calendar',
    detail: t('See your day and manage shifts.', 'Gestisci appuntamenti e turni.') },
  { role: 'owner', title: t('Owner','Titolare'), icon: ChartNoAxesCombined, path: '/owner/calendar',
    detail: t('Manage the team and track revenue.', 'Gestisci lo staff e consulta gli incassi.') },
] as const

function useSwitch() {
  const client = useQueryClient()
  const navigate = useNavigate()
  return useMutation({
    mutationFn: async ({ role, reset }: {role:Role, reset?:boolean}) =>
      (await api.post<DemoSession>(reset ? '/demo/reset' : '/demo/session', {role})).data,
    onSuccess: async (data, input) => {
      await client.cancelQueries()
      client.clear()
      logout()
      sessionStorage.removeItem('customer')
      if (input.reset) sessionStorage.removeItem('selectedDay')
      sessionStorage.setItem('demo', JSON.stringify(data))
      if (data.role === 'customer') saveCustomer(data.token)
      else saveStaff(data.token)
      navigate(roles.find(item => item.role === data.role)!.path, {replace:true})
      window.scrollTo(0,0)
    },
  })
}

function SwitchError({ error }: {error:unknown}) {
  if (isAxiosError(error) && error.response?.data?.code === 'DEMO_BARBER_INACTIVE') {
    return <p role="alert" className="p-3 text-center bg-red-50 text-red-800 text-sm">
      {t('Andrea is inactive. Choose Owner → Barbers to reactivate him.', 'Andrea non è attivo. Seleziona Titolare → Barbieri per riattivarlo.')}
    </p>
  }
  return <p role="alert" className="p-3 text-center bg-red-50 text-red-800 text-sm">
    {t('Could not open the demo. Try choosing a role again.', 'Demo non disponibile. Riprova a scegliere un ruolo.')}
  </p>
}

export function Showroom() {
  const action = useSwitch()
  return <main className="showroom">
    <div className="shop-art"><img src="/officina.svg" alt="" width="520" height="520" /></div>
    <section>
      <p className="kicker">{t('Interactive demo','Demo interattiva')}</p>
      <h1>{t('Step inside the shop.', 'Entra in bottega.')}</h1>
      <p className="intro">{t('Choose a role to start. Switch anytime to see the same booking from all three sides.', 'Scegli un ruolo. Puoi cambiarlo quando vuoi per seguire la stessa prenotazione da tre punti di vista.')}</p>
      {new URLSearchParams(location.search).has('expired') && <p role="status">{t('Session expired. Start a new visit.', 'Sessione scaduta. Inizia una nuova visita.')}</p>}
      <div className="role-list" aria-busy={action.isPending}>
        {roles.map(({role,title,icon:Icon,detail}) => <button key={role} disabled={action.isPending} onClick={() => action.mutate({role})}>
          <span className="role-icon"><Icon size={22} strokeWidth={1.7}/></span>
          <span><strong>{title}</strong><small>{action.isPending && action.variables.role === role ? t('Opening…','Apertura…') : detail}</small></span>
          <ArrowUpRight aria-hidden size={21}/>
        </button>)}
      </div>
      {action.isError && <SwitchError error={action.error} />}
      <p className="mt-5 text-xs text-slate-500">{t('Private demo · Sample data only · No messages sent', 'Demo privata · Dati simulati · Nessun invio reale')}</p>
    </section>
  </main>
}

function InboxButton() {
  const dialog = useRef<HTMLDialogElement>(null)
  const inbox = useMutation({ mutationFn: async () => (await api.get<InboxItem[]>('/demo/inbox')).data })
  const title = t('Inbox', 'Messaggi')
  return <>
    <button aria-label={title} title={title} onClick={() => { dialog.current?.showModal(); inbox.mutate() }}><Inbox size={18}/></button>
    <dialog className="m-auto w-[min(94vw,420px)] p-6 rounded-2xl backdrop:bg-black/50" ref={dialog} aria-labelledby="inbox">
      <div className="flex items-center justify-between mb-5">
        <h2 className="text-xl" id="inbox">{title}</h2>
        <button aria-label={t('Close','Chiudi')} onClick={() => dialog.current?.close()}><X size={20}/></button>
      </div>
      {inbox.isPending && <p role="status">{t('Loading…','Caricamento…')}</p>}
      {inbox.isError && <button onClick={() => inbox.mutate()}>{t('Try again','Riprova')}</button>}
      {inbox.data?.length === 0 && <p>{t('No messages yet.', 'Nessun messaggio.')}</p>}
      {inbox.data?.map((message,i) => <div key={i} className="py-3 border-t border-slate-200 text-sm break-words">
        {message.kind === 'invite' && message.token
          ? <Link className="underline" to={'/invite/' + message.token} onClick={() => dialog.current?.close()}>{t('Open staff invitation','Apri invito staff')}</Link>
          : message.kind === 'otp' ? <b>{t('Verification code', 'Codice di verifica')} · {message.code}</b> : message.kind === 'confirmation' ? message.body.replace('Prenotazione confermata per', t('Booking confirmed for', 'Prenotazione confermata per')) : message.body}
      </div>)}
    </dialog>
  </>
}

export function DemoFrame() {
  const { pathname } = useLocation()
  const session = getDemo()
  const action = useSwitch()
  const [reset, setReset] = useState(false)
  const resetText = t('Reset demo','Ripristina demo')
  if (!session && pathname !== '/') return <Navigate to="/" replace/>
  return <>
    <header className="demo-head">
      <Link to="/" className="wordmark"><img width="34" height="34" src="/mark.svg" alt=""/>Barbit</Link>
      {session && pathname !== '/' && <nav aria-label={t('Demo role','Ruolo demo')}>
        {roles.map(({role,title}) => <button key={role} disabled={action.isPending}
          aria-pressed={session.role === role} onClick={() => action.mutate({role})}>{title}</button>)}
      </nav>}
      <div className="tools">
        {session && <><InboxButton/><button aria-label={resetText} title={resetText} disabled={action.isPending} onClick={() => setReset(true)}><RotateCcw size={17}/></button></>}
        <button title={lang === 'en' ? 'Italiano' : 'English'} onClick={() => {
          localStorage.setItem('language', lang === 'en' ? 'it' : 'en')
          location.reload()
        }}><Globe size={16}/> {lang === 'en' ? 'IT' : 'EN'}</button>
      </div>
    </header>
    {action.isError && <SwitchError error={action.error}/>}
    {session && <ConfirmDialog open={reset} title={resetText} description={t('Replace your bookings and changes with fresh sample data?', 'Sostituire le tue prenotazioni e modifiche con nuovi dati di esempio?')}
      onCancel={() => setReset(false)} onConfirm={() => { setReset(false); action.mutate({role: session.role, reset:true}) }}/>}
    <div key={session?.sessionId + ':' + session?.role}><Outlet/></div>
  </>
}
