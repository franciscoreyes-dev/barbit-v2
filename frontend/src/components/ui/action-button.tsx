import { useEffect, useState, type ComponentProps } from 'react'
import { Check, CircleAlert, LoaderCircle } from 'lucide-react'
import { t } from '@/lib/i18n'
import { usePendingIndicator } from '@/hooks/usePendingIndicator'
import { Button } from './button'

interface ActionProps extends ComponentProps<typeof Button> {
  mutation?: {
    status: 'idle' | 'pending' | 'success' | 'error'
    submittedAt: number
  }
  pendingLabel?: string
  successLabel?: string
}

export function ActionButton({ mutation, pendingLabel = t('Saving…', 'Salvataggio…'),
  successLabel = t('Saved', 'Salvato'), children, disabled, ...props }: ActionProps) {
  const status = mutation?.status ?? 'idle'
  const submittedAt = mutation?.submittedAt
  const busy = status === 'pending'
  const indicator = usePendingIndicator(busy, 480, submittedAt)
  const pending = indicator && status !== 'idle'
  const retry = t('Try again', 'Riprova')
  const [expired, setExpired] = useState<number>()
  useEffect(() => {
    if (pending || (status !== 'success' && status !== 'error')) return
    const timer = window.setTimeout(() => setExpired(submittedAt), 3000)
    return () => window.clearTimeout(timer)
  }, [status, submittedAt, pending])

  const saved = status === 'success' && expired !== submittedAt
  const failed = status === 'error' && expired !== submittedAt
  const feedback = pending ? 'pending' : saved || failed ? status : undefined
  return (
    <Button {...props} aria-label={feedback ? undefined : props['aria-label']}
      disabled={disabled || busy || pending || saved} aria-live="polite" aria-atomic="true" aria-busy={busy || pending}
      data-feedback={feedback}>
      <span className="action-stack">
        <span aria-hidden className="action-size" data-label={pendingLabel} />
        <span aria-hidden className="action-size" data-label={retry} />
        <span aria-hidden className="action-size" data-label={successLabel} />
        <span className="action-content action-idle" aria-hidden={!!feedback}>{children}</span>
        {feedback && (
          <span key={feedback} className="action-content action-result">
            {pending ? <><LoaderCircle size={17} className="animate-spin" aria-hidden />{pendingLabel}</>
              : saved ? <><Check size={17} aria-hidden />{successLabel}</>
              : <><CircleAlert size={17} aria-hidden />{retry}</>}
          </span>
        )}
      </span>
    </Button>
  )
}
