import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { Check, CircleAlert, X } from 'lucide-react'
import { t } from '@/lib/i18n'

type Message = { text: string; error?: boolean }
const FeedbackContext = createContext<(text: string, error?: boolean) => void>(() => {})

export function useNotify() {
  return useContext(FeedbackContext)
}

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<Message>()
  const notify = useCallback((text: string, error = false) => setMessage({ text, error }), [])
  useEffect(() => {
    if (!message) return
    const timer = window.setTimeout(() => setMessage(undefined), 4200)
    return () => window.clearTimeout(timer)
  }, [message])

  return <FeedbackContext.Provider value={notify}>
    {children}
    <div role="status" aria-atomic="true" className="feedback-region">
      {message && <div className="feedback-toast animate-fade-in">
        {message.error ? <CircleAlert size={20} aria-hidden /> : <Check size={20} aria-hidden />}
        <span>{message.text}</span>
        <button type="button" className="grid size-11 shrink-0 place-items-center" aria-label={t('Dismiss', 'Chiudi')}
          onClick={() => setMessage(undefined)}><X size={17} aria-hidden /></button>
      </div>}
    </div>
  </FeedbackContext.Provider>
}
