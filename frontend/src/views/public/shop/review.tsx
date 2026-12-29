import { useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { LanguageButton } from '@/components/ui/language-button'
import type { ApiBarber, ApiBarberService } from '@/types'
import { lang, t } from '@/lib/i18n'
import 'tailwindcss/preflight.css'
import '@fontsource-variable/manrope'
import '@fontsource-variable/fraunces'
import ShopDesigns from './ShopDesigns'
import { ServiceInfo } from './controls'

const shop = { id: 'officina', slug: 'officina-barber', name: 'Officina Barber',
  address: 'Via Brera 18', city: 'Milano', timezone: 'Europe/Rome' }
const menu = [
  { name: 'Classic Cut', duration_minutes: 30, price: '30' },
  { name: 'Signature Fade', duration_minutes: 45, price: '38' },
  { name: 'Rituale Barba', duration_minutes: 30, price: '24' },
  { name: 'Cut & Shave', duration_minutes: 60, price: '52' },
]
const barbers = ['Andrea Riva', 'Luca Conti'].map((name, i) => ({
  id: String(i), user_id: String(i), name, is_active: true,
  services: menu.map((s, j) => ({ ...s, id: i + '-' + j, barber_id: String(i), is_active: true })),
}))

function Review() {
  const initial = document.body.dataset.initialDesign
  const focused = initial === 'Cobalt'
  const [design, setDesign] = useState(focused ? initial : location.hash.slice(1) || initial || 'Studio')
  const [choice, setChoice] = useState<{ barber: ApiBarber; service: ApiBarberService }>()
  const dialog = useRef<HTMLDialogElement>(null)
  return <ShopDesigns shop={shop} barbers={barbers} design={design}
    onDesign={focused ? undefined : name => {
      history.replaceState(null, '', '#' + name)
      setDesign(name)
    }}
    onBook={(barber, service) => {
      setChoice({ barber, service })
      dialog.current?.showModal()
    }}
    tools={<>
      <LanguageButton />
      <dialog ref={dialog} aria-labelledby="review-title" className="shop-review">
        <h2 id="review-title">{choice?.barber.name}</h2>
        {choice && <div><ServiceInfo service={choice.service} /></div>}
        <p>{t('In the app, you’ll pick a date and time next. This preview doesn’t create a booking.',
          'Nell’app sceglierai data e ora. Questa anteprima non crea una prenotazione.')}</p>
        <button onClick={() => dialog.current?.close()}>{t('Back to the shop', 'Torna al salone')}</button>
      </dialog>
    </>} />
}

document.documentElement.lang = lang
createRoot(document.getElementById('root')!).render(<Review />)
