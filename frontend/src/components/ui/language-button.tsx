import { Languages } from 'lucide-react'
import { lang, t } from '@/lib/i18n'

export function LanguageButton() {
  const next = lang === 'en' ? 'it' : 'en'
  const label = t('Switch to Italian', 'Passa all’inglese')
  return (
    <button type="button" className="language-button" aria-label={label} title={label} onClick={() => {
      localStorage.setItem('language', next)
      location.reload()
    }}>
      <Languages size={19} aria-hidden />
      <span>{next.toUpperCase()}</span>
    </button>
  )
}
