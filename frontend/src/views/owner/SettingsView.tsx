import { ActionButton } from '@/components/ui/action-button'
import { useNotify } from '@/components/ui/feedback'
import { isAxiosError } from 'axios'
import { Save } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useUpdateShop } from '@/hooks/useShops'
import { useStaffShop } from '@/components/layout/StaffLayout'
import { Failure, field, PageTitle, panel } from '@/components/layout/StaffUI'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { locale, t } from '@/lib/i18n'

const schema = z.object({
  name: z.string().trim().min(2, t('Enter at least two characters.', 'Inserisci almeno due caratteri.')),
  city: z.string().trim().min(2, t('Enter the city.', 'Inserisci la città.')).max(100),
  address: z.string().trim().max(300),
  phone: z.string().trim(),
  email: z.string().trim().email(t('Enter a valid email address.', 'Inserisci un indirizzo email valido.')).or(z.literal('')),
})
type Form = z.infer<typeof schema>
const fields = [
  { id: 'name', label: t('Shop name', 'Nome negozio'), type: 'text' },
  { id: 'address', label: t('Address', 'Indirizzo'), type: 'text' },
  { id: 'city', label: t('City', 'Città'), type: 'text' },
  { id: 'phone', label: t('Phone', 'Telefono'), type: 'tel' },
  { id: 'email', label: 'Email', type: 'email' },
] as const

function LocalTime({ timeZone }: { timeZone: string }) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 10_000)
    return () => window.clearInterval(timer)
  }, [])
  const time = new Intl.DateTimeFormat(locale, {
    timeZone, hour: '2-digit', minute: '2-digit', timeZoneName: 'short',
  }).format(now)
  return <div className={field}>
    <span>{t('Local time at saved location', 'Ora locale nella sede salvata')}</span>
    <time dateTime={now.toISOString()} className="block font-medium tabular-nums">{time}</time>
  </div>
}

export default function SettingsView() {
  const notify = useNotify()
  const shop = useStaffShop()
  const update = useUpdateShop(shop.id)
  const { register, handleSubmit, reset, setError, formState: { errors, isDirty, dirtyFields } } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: shop.name, city: shop.city ?? '', address: shop.address ?? '',
      phone: shop.phone ?? '', email: shop.email ?? '',
    },
  })

  function save(data: Form) {
    const patch: Partial<Form> = {}
    for (const { id } of fields) {
      if (!dirtyFields[id]) continue
      if (!data[id]) {
        setError(id, { message: t('Enter a replacement value.', 'Inserisci un valore sostitutivo.') }, { shouldFocus: true })
        return
      }
      patch[id] = data[id]
    }
    update.mutate(patch, { onSuccess: () => reset(data) })
  }

  const code = isAxiosError(update.error) ? update.error.response?.data?.code : undefined
  const messages: Record<string, string> = {
    SLUG_TAKEN: t('This shop name is taken. Choose another.', 'Nome negozio già in uso. Scegline un altro.'),
    ADDRESS_UNRESOLVED: t('Check the street and city. Include the postal code to narrow the search.', 'Controlla via e città. Aggiungi il CAP per precisare l’indirizzo.'),
    GEOCODER_UNAVAILABLE: t('Address lookup is unavailable. Try again shortly.', 'Verifica dell’indirizzo non disponibile. Riprova tra poco.'),
    ADDRESS_CHANGED: t('The address changed elsewhere. Reload before saving.', 'L’indirizzo è stato modificato altrove. Ricarica prima di salvare.'),
  }

  return (
    <div>
      <PageTitle title={t('Shop settings', 'Impostazioni negozio')} detail={shop.name} />
      <form className={panel} noValidate onChange={() => update.reset()} onSubmit={handleSubmit(save)}>
        <fieldset disabled={update.isPending} className="grid min-w-0 gap-5 sm:grid-cols-2">
          {fields.map(({ id, label, type }) => (
            <div key={id} className={field}>
              <label htmlFor={id}>{label}</label>
              <Input id={id} type={type} {...register(id)} aria-invalid={!!errors[id]}
                aria-describedby={errors[id] ? id + '-error' : undefined} />
              {errors[id] && <p id={id + '-error'} className="text-sm text-red-800" role="alert">{errors[id]?.message}</p>}
            </div>
          ))}
          <LocalTime timeZone={shop.timezone} />
        </fieldset>
        <p className="mt-4 text-sm text-slate-600">
          {t('Saving the address and city sets the time zone for bookings, hours and reports.',
            'Quando salvi indirizzo e città, il fuso orario si aggiorna per prenotazioni, orari e statistiche.')}
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <ActionButton type="submit" mutation={update} disabled={!isDirty || update.isPending} className="min-h-11 gap-2">
            <Save size={16} aria-hidden />{t('Save', 'Salva')}
          </ActionButton>
          {isDirty && <Button type="button" variant="ghost" disabled={update.isPending} onClick={() => { reset(); update.reset(); notify(t('Changes discarded', 'Modifiche annullate')) }}>
            {t('Discard changes', 'Annulla modifiche')}
          </Button>}
          {update.isError && <Failure>{messages[code]}</Failure>}
        </div>
      </form>
    </div>
  )
}
