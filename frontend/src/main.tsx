import { StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { FeedbackProvider } from './components/ui/feedback'
import { ErrorBoundary } from './components/ErrorBoundary'
import { router } from './router'
import '@fontsource-variable/geist'
import './styles/cobalt.css'
import './views/public/shop/cobalt.css'
import { lang, t } from './lib/i18n'
import './index.css'

document.documentElement.lang = lang

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 60_000, retry: 1 },
  },
})

function SuspenseFallback() {
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center" aria-busy="true" aria-label={t('Loading', 'Caricamento')}>
      <div className="flex flex-col items-center gap-3">
        <div className="w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
        <span className="text-slate-500 text-sm">{t('Loading…', 'Caricamento…')}</span>
      </div>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <FeedbackProvider>
          <Suspense fallback={<SuspenseFallback />}>
            <RouterProvider router={router} />
          </Suspense>
        </FeedbackProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  </StrictMode>
)
