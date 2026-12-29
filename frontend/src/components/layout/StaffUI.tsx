import type { ReactNode } from 'react'
import { AlertCircle, RefreshCw } from 'lucide-react'
import { Skeleton } from '@/components/ui/skeleton'
import { locale, t } from '@/lib/i18n'

export const panel = 'surface'
export const field = 'block min-w-0 space-y-1.5 text-sm font-medium text-slate-700'
export const sectionTitle = 'section-title'

export function PageTitle({ title, detail, children }: { title: string; detail?: string; children?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        {detail && <p className="page-detail mb-1.5">{detail}</p>}
        <h1 className="page-title">{title}</h1>
      </div>
      {children}
    </header>
  )
}

export function Loading() {
  return (
    <div role="status" className="space-y-2 py-2">
      <span className="sr-only">{t('Loading…', 'Caricamento…')}</span>
      <Skeleton className="h-20 w-full rounded-xl" />
      <Skeleton className="h-12 w-full rounded-xl" />
    </div>
  )
}

export function Failure({ children }: { children?: ReactNode }) {
  return (
    <p role="alert" className="flex items-start gap-2 py-2 text-sm text-red-800">
      <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden />
      {children ?? t('Changes could not be saved. Check the details and try again.', 'Salvataggio non riuscito. Controlla i dati e riprova.')}
    </p>
  )
}

export function Retry({ retry, message }: { retry: () => void; message?: string }) {
  return (
    <div className="my-2 rounded-xl border border-red-200 bg-white p-3">
      <Failure>{message ?? t('Could not load data.', 'Caricamento non riuscito.')}</Failure>
      <button type="button" onClick={() => retry()} className="flex min-h-11 items-center gap-1 text-sm font-semibold text-blue-700">
        <RefreshCw size={14} aria-hidden />{t('Retry', 'Riprova')}
      </button>
    </div>
  )
}

export function Saved({ children }: { children?: ReactNode }) {
  return <p role="status" className="text-sm font-semibold text-blue-700">{children ?? t('Saved', 'Salvato')}</p>
}

const currency = new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR' })
export function euros(value: string | number) {
  return currency.format(Number(value))
}
