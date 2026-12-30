import { Hint } from '@/components/ui/hint'
import wordmark from '@/barbit.svg'
import { isAxiosError } from 'axios'
import { Suspense, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Link, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { LoaderCircle, CalendarCheck, ChartNoAxesCombined, Inbox, LogOut, RotateCcw, Scissors, X } from 'lucide-react'
import { useInbox } from '@/hooks/useInbox'
import { useNotify } from '@/components/ui/feedback'
import api from '@/lib/api'
import { getDemo, saveCustomer, type DemoSession, type Role } from '@/lib/demo'
import { getStoredUser, saveStaff, logout } from '@/lib/auth'
import { DockTarget, type Dock } from '@/components/layout/MobileDock'
import { DotField } from '@/components/ui/dot-field'
import { LanguageButton } from '@/components/ui/language-button'
import { usePendingIndicator } from '@/hooks/usePendingIndicator'
import { t } from '@/lib/i18n'
import { PhotoSplit } from '@/components/layout/PhotoSplit'
import { useAuth } from '@/hooks/useAuth'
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
  const notify = useNotify()
  const client = useQueryClient()
  const navigate = useNavigate()
  return useMutation({
    mutationFn: async ({ role, reset }: {role:Role, reset?:boolean}) =>
      (await api.post<DemoSession>(reset ? '/demo/reset' : '/demo/session', {
        role, shopId: reset ? undefined : getDemo()?.shopId, barberId: reset ? undefined : getDemo()?.barberId,
      })).data,
    onSuccess: async (data, input) => {
      await client.cancelQueries()
      client.clear()
      logout()
      sessionStorage.removeItem('customer')
      if (input.reset) sessionStorage.removeItem('selectedDay')
      sessionStorage.setItem('demo', JSON.stringify(data))
      if (data.role === 'customer') saveCustomer(data.token)
      else saveStaff(data.token)
      // Leave the previous staff route before its guard sees the new role.
      navigate(roles.find(item => item.role === data.role)!.path, { replace: true, flushSync: true })
      if (input.reset) notify(t('Demo reset', 'Demo ripristinata'))
      window.scrollTo(0,0)
    },
  })
}

function SwitchError({ error }: {error:unknown}) {
  if (isAxiosError(error) && error.response?.data?.code === 'DEMO_BUSY') {
    return <p role="alert" className="p-3 text-center bg-red-50 text-red-800 text-sm">
      {t('The demo is busy. Try again in a minute.', 'Demo occupata. Riprova tra un minuto.')}
    </p>
  }
  if (isAxiosError(error) && error.response?.data?.code === 'DEMO_BARBER_INACTIVE') {
    return <p role="alert" className="p-3 text-center bg-red-50 text-red-800 text-sm">
      {t('This barber is inactive. Choose Owner → Barbers to reactivate them.', 'Barbiere non attivo. Seleziona Titolare → Barbieri per riattivarlo.')}
    </p>
  }
  return <p role="alert" className="p-3 text-center bg-red-50 text-red-800 text-sm">
    {t('Could not open the demo. Try choosing a role again.', 'Demo non disponibile. Riprova a scegliere un ruolo.')}
  </p>
}

export function Showroom() {
  const action = useSwitch()
  const opening = usePendingIndicator(action.isPending, 0, action.submittedAt)
  return <PhotoSplit title={t('Step inside the shop.', 'Entra in bottega.')}>
      <p className="mb-2 text-sm font-medium text-blue-700">{t('Interactive demo','Demo interattiva')}</p>
      <h1 className="page-title">{t('Choose your role', 'Scegli il tuo ruolo')}</h1>
      <p className="mt-3 max-w-[48ch] text-slate-600">{t('Switch anytime to see the same booking from all three sides.', 'Cambia ruolo quando vuoi per seguire la stessa prenotazione da tre punti di vista.')}</p>
      {new URLSearchParams(location.search).has('expired') && <p role="status">{t('Session expired. Start a new visit.', 'Sessione scaduta. Inizia una nuova visita.')}</p>}
      <div className="role-list" aria-busy={action.isPending}>
        {roles.map(({role,title,icon:Icon,detail}) => <button key={role} disabled={action.isPending} onClick={() => action.mutate({role})}>
          <span className="role-icon">{opening && action.isPending && action.variables.role === role
            ? <LoaderCircle size={22} className="animate-spin" /> : <Icon size={22} strokeWidth={1.7}/>}</span>
          <span><strong>{title}</strong><small>{opening && action.isPending && action.variables.role === role ? t('Opening…','Apertura…') : detail}</small></span>
        </button>)}
      </div>
      {action.isError && <SwitchError error={action.error} />}
      <p className="mt-5 text-xs text-slate-500">{t('Private demo · Sample data only · No messages sent', 'Demo privata · Dati simulati · Nessun invio reale')}</p>
  </PhotoSplit>
}

function InboxButton({ sessionId }: { sessionId: string }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const inbox = useInbox(sessionId)
  const [open, setOpen] = useState(false)
  // Demo messages are append-only. A reset creates a new session and read position.
  const key = 'barbit:inbox-read:' + sessionId
  const [seen, setSeen] = useState(() => Number(sessionStorage.getItem(key) ?? 0))
  const count = inbox.data?.length ?? 0
  const unread = count > seen
  useEffect(() => {
    if (!open || !unread || !dialog.current?.open) return
    sessionStorage.setItem(key, String(count))
    setSeen(count)
  }, [open, unread, count, key])
  const title = t('Inbox', 'Messaggi')
  return <>
    <Hint title={title}>
      <button className="relative" aria-label={title} aria-haspopup="dialog"
        aria-describedby={unread ? 'inbox-unread' : undefined}
        onClick={() => { dialog.current?.showModal(); setOpen(true); void inbox.refetch() }}>
        <Inbox size={18} aria-hidden />
        {unread && <span className="inbox-dot" id="inbox-unread">
          <span className="sr-only">{t('Unread messages', 'Messaggi non letti')}</span>
        </span>}
      </button>
    </Hint>
    <dialog className="m-auto w-[min(94vw,420px)] p-6 rounded-2xl backdrop:bg-black/50" ref={dialog} onClose={() => setOpen(false)} aria-labelledby="inbox">
      <div className="flex items-center justify-between mb-5">
        <h2 className="text-xl" id="inbox">{title}</h2>
        <button aria-label={t('Close','Chiudi')} onClick={() => dialog.current?.close()}><X size={20}/></button>
      </div>
      {inbox.isPending && <p role="status">{t('Loading…','Caricamento…')}</p>}
      {inbox.isError && <button onClick={() => inbox.refetch()}>{t('Try again','Riprova')}</button>}
      {inbox.data?.length === 0 && <p>{t('No messages yet.', 'Nessun messaggio.')}</p>}
      {inbox.data?.map((message,i) => <div key={i} className="py-3 border-t border-slate-200 text-sm break-words">
        {message.kind === 'invite' && message.token
          ? <Link className="underline" to={'/invite/' + message.token} onClick={() => dialog.current?.close()}>{t('Open staff invitation','Apri invito staff')}</Link>
          : message.kind === 'otp' ? <b>{t('Verification code', 'Codice di verifica')} · {message.code}</b> : message.kind === 'confirmation' ? message.body.replace('Prenotazione confermata per', t('Booking confirmed for', 'Prenotazione confermata per')) : message.body}
      </div>)}
    </dialog>
  </>
}

function Frame({ children, menu, tools }: { children: ReactNode; menu?: ReactNode; tools?: ReactNode }) {
  const { pathname } = useLocation()
  const header = useRef<HTMLElement>(null)
  const scrollPane = useRef<HTMLDivElement>(null)
  const topDock = useRef<HTMLDivElement>(null)
  const bottomDock = useRef<HTMLDivElement>(null)
  const [target, setTarget] = useState<Dock | null>(null)

  useLayoutEffect(() => {
    const mobile = window.matchMedia('(width < 768px)')
    const update = () => setTarget({
      element: mobile.matches ? bottomDock.current! : topDock.current!,
      mobile: mobile.matches,
    })
    update()
    mobile.addEventListener('change', update)
    return () => mobile.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    const element = header.current!
    const pane = scrollPane.current!
    const observer = new ResizeObserver(() => {
      // Match the content edge even when the OS uses overlay scrollbars.
      element.parentElement!.style.setProperty('--scrollbar-width', (pane.offsetWidth - pane.clientWidth) + 'px')
      document.documentElement.style.setProperty('--header-height', element.offsetHeight + 'px')
    })
    observer.observe(element)
    observer.observe(pane)
    return () => {
      observer.disconnect()
      document.documentElement.style.removeProperty('--header-height')
    }
  }, [])
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
    scrollPane.current?.scrollTo(0, 0)
  }, [pathname, target])
  return <div className="app-frame" data-design="Cobalt">
    <header ref={header} className="app-head">
      <div className="frame-width head-row">
        <Link to="/" className="wordmark"><picture><source media="(max-width: 560px)" srcSet="/mark.svg" /><img src={wordmark} alt="Barbit" /></picture></Link>
        {menu}
        <div className="tools">{tools}</div>
      </div>
    </header>
    <div className="app-subhead" ref={topDock} />
    <div className="app-scroll" ref={scrollPane}>
      <DockTarget.Provider value={target}>
        <div className="app-body">
          <DotField />
          <Suspense fallback={<p role="status" className="frame-width py-10 text-slate-600">{t('Loading…', 'Caricamento…')}</p>}>
            {children}
          </Suspense>
        </div>
      </DockTarget.Provider>
    </div>
    <div className="app-dock" ref={bottomDock} />
  </div>
}

export function AppFrame() {
  const { pathname } = useLocation()
  const user = getStoredUser()
  const { logout: signOut } = useAuth()
  const notify = useNotify()
  const navigate = useNavigate()
  const staff = /^\/(barber|owner)\//.test(pathname)
  const auth = /^\/(invite|auth)\//.test(pathname)
  return <Frame tools={staff ? (
    <button onClick={() => { signOut(); notify(t('Signed out', 'Disconnessione effettuata')); navigate('/auth/login', { replace: true }) }}>
      <LogOut size={16} aria-hidden />{t('Sign out', 'Esci')}
    </button>
  ) : !auth && <Link to={user ? '/' + user.role + '/calendar' : '/auth/login'}>
    {user ? t('Calendar', 'Calendario') : t('Staff sign in', 'Accesso staff')}
  </Link>}>
    <Outlet />
  </Frame>
}

export function DemoFrame() {
  const { pathname } = useLocation()
  const session = getDemo()
  const action = useSwitch()
  const opening = usePendingIndicator(action.isPending, 0, action.submittedAt)
  const [reset, setReset] = useState(false)
  const resetText = t('Reset demo','Ripristina demo')
  if (!session && pathname !== '/') return <Navigate to="/" replace/>
  return <Frame
    menu={session && pathname !== '/' && <nav className="role-switch" aria-label={t('Demo role','Ruolo demo')}>
        {roles.map(({role,title}) => <button key={role} disabled={action.isPending}
          aria-pressed={session.role === role} onClick={() => action.mutate({role})}>
          {opening && action.isPending && action.variables.role === role && !action.variables.reset ? t('Opening…', 'Apertura…') : title}
        </button>)}
      </nav>}
    tools={<>
        {session && <>
          <InboxButton key={session.sessionId} sessionId={session.sessionId} />
          <Hint title={resetText}>
            <button aria-label={resetText} disabled={action.isPending} onClick={() => setReset(true)}><RotateCcw size={17}/></button>
          </Hint>
        </>}
        <LanguageButton />
    </>}>
    {action.isError && <SwitchError error={action.error}/>}
    {session && <ConfirmDialog open={reset} pending={action.isPending} title={resetText} description={t('Replace your bookings and changes with fresh sample data?', 'Sostituire le tue prenotazioni e modifiche con nuovi dati di esempio?')}
      onCancel={() => setReset(false)} onConfirm={() => { action.mutate({role: session.role, reset:true}, { onSettled: () => setReset(false) }) }}/>}
    <div key={session?.sessionId + ':' + session?.role}><Outlet/></div>
  </Frame>
}
