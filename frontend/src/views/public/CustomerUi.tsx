import type { ReactNode } from 'react'
import { ArrowLeft, CalendarDays, Clock3, MapPin, Scissors } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Skeleton } from '@/components/ui/skeleton'
import { shopTime, t } from '@/lib/i18n'
import { isDemo } from '@/lib/demo'
import { longDate, price, type Booking } from './customer'

export const explore = isDemo ? '/explore' : '/'
export const title = 'text-3xl font-semibold tracking-tight text-blue-900 sm:text-4xl'
export const card = 'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6'
export const accent = 'text-xs font-bold uppercase tracking-[0.14em] text-[#99452d]'
export const action = 'inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 text-sm font-bold text-white transition-colors hover:bg-blue-800'

export function Page({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  return (
    <main className={`mx-auto w-full px-4 pb-16 pt-5 text-slate-900 [overflow-wrap:anywhere] sm:px-7 sm:pt-10 ${wide ? 'max-w-5xl' : 'max-w-2xl'}`}>
      {children}
    </main>
  )
}

export function BackLink({ to = explore, children = t('Find a barber', 'Trova un barbiere') }: { to?: string; children?: ReactNode }) {
  return (
    <Link to={to} className="mb-4 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-slate-600 hover:text-blue-800">
      <ArrowLeft size={17} aria-hidden />{children}
    </Link>
  )
}

export function Loading() {
  return (
    <div role="status" className="space-y-3">
      <span className="sr-only">{t('Loading…', 'Caricamento…')}</span>
      <Skeleton className="h-6 w-40" /><Skeleton className="h-28 w-full rounded-2xl" />
    </div>
  )
}

export function Failure({ children, retry }: { children: ReactNode; retry?: () => void }) {
  return (
    <div role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">
      {children}
      {retry && <button className="ml-2 min-h-11 font-bold underline" onClick={retry} type="button">{t('Try again', 'Riprova')}</button>}
    </div>
  )
}

export function Summary({ booking }: { booking: Booking }) {
  const { shopName, barberName, service, startTime, timezone } = booking
  return (
    <section className={card} aria-label={t('Booking details', 'Dettagli della prenotazione')}>
      <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
        <h2 className="text-xl font-semibold text-blue-900">{service.name}</h2>
        {service.price != null && <strong className="whitespace-nowrap text-blue-800">{price(service.price)}</strong>}
      </div>
      <div className="mt-4 space-y-3 text-sm text-slate-700 [&>p]:flex [&>p]:items-center [&>p]:gap-3 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-[#99452d]">
        <p><MapPin aria-hidden />{shopName}</p>
        <p><Scissors aria-hidden />{barberName}</p>
        <p><CalendarDays aria-hidden />{longDate(startTime, timezone)}</p>
        <p><Clock3 aria-hidden />{shopTime(startTime, timezone)} · {service.duration_minutes} {t('min', 'min')} · {timezone}</p>
      </div>
    </section>
  )
}
