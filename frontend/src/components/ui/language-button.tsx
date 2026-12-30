import { Hint } from '@/components/ui/hint'
import { useEffect, useId, useRef, useState } from 'react'
import { Check, ChevronDown, Languages } from 'lucide-react'
import { lang, t } from '@/lib/i18n'

const languages = [['en', 'English'], ['it', 'Italiano']] as const

export function LanguageButton() {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const id = useId()
  const focusLast = useRef(false)
  const label = t('Language', 'Lingua')

  useEffect(() => {
    if (!open) return
    const items = root.current!.querySelectorAll<HTMLButtonElement>('[role=menuitemradio]')
    items[focusLast.current ? items.length - 1 : 0].focus()
    const dismiss = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', dismiss)
    return () => document.removeEventListener('pointerdown', dismiss)
  }, [open])

  function close() {
    setOpen(false)
    trigger.current?.focus()
  }

  return <div ref={root} className="language-picker"
    onBlur={event => { if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false) }}
    onKeyDown={event => {
      if (event.key === 'Escape' && open) close()
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        if (!open) {
          focusLast.current = event.key === 'ArrowUp'
          setOpen(true)
          return
        }
        const options = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role=menuitemradio]'))
        const index = options.indexOf(event.target as HTMLButtonElement)
        const step = event.key === 'ArrowDown' ? 1 : -1
        options[(index + step + options.length) % options.length].focus()
      }
    }}>
    <Hint title={label}>
      <button ref={trigger} type="button" className="language-button" aria-label={label}
        aria-haspopup="menu" aria-expanded={open} aria-controls={id} onClick={() => { focusLast.current = false; setOpen(!open) }}>
        <Languages size={19} aria-hidden />
        <span>{lang.toUpperCase()}</span>
        <ChevronDown size={14} aria-hidden />
      </button>
    </Hint>
    <div id={id} role="menu" aria-label={label} hidden={!open}>
      {languages.map(([code, name]) =>
        <button key={code} type="button" role="menuitemradio" aria-checked={lang === code} lang={code}
          onClick={() => {
            close()
            if (code === lang) return
            localStorage.setItem('language', code)
            location.reload()
          }}>
          {name}{lang === code && <Check size={16} aria-hidden />}
        </button>
      )}
    </div>
  </div>
}
