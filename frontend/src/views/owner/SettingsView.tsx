import { ActionButton } from '@/components/ui/action-button'
import { useNotify } from '@/components/ui/feedback'
import { isAxiosError } from 'axios'
import { Save } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useUpdateShop } from '@/hooks/useShops'
import { useStaffShop } from '@/components/layout/StaffLayout'
import { Failure, field, PageTitle, panel } from '@/components/layout/StaffUI'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { t } from '@/lib/i18n'

const schema = z.object({
  name: z.string().trim().min(2, t('Enter at least two characters.', 'Inserisci almeno due caratteri.')),
  city: z.string().trim(),
  address: z.string().trim(),
  phone: z.string().trim(),
  email: z.string().trim().email(t('Enter a valid email address.', 'Inserisci un indirizzo email valido.')).or(z.literal('')),
  timezone: z.string().trim().refine(value => {
    try {
      new Intl.DateTimeFormat('en', { timeZone: value })
      return !/^[+-]/.test(value)
    } catch {
      return false
    }
  }, t('Use a time zone such as Europe/Rome.', 'Usa un fuso orario come Europe/Rome.')),
})
type Form = z.infer<typeof schema>
const fields = [
  { id: 'name', label: t('Shop name', 'Nome negozio'), type: 'text' },
  { id: 'timezone', label: t('Time zone', 'Fuso orario'), type: 'text' },
  { id: 'address', label: t('Address', 'Indirizzo'), type: 'text' },
  { id: 'city', label: t('City', 'Città'), type: 'text' },
  { id: 'phone', label: t('Phone', 'Telefono'), type: 'tel' },
  { id: 'email', label: 'Email', type: 'email' },
] as const

export default function SettingsView() {
  const notify = useNotify()
  const shop = useStaffShop()
  const update = useUpdateShop(shop.id)
  const { register, handleSubmit, reset, setError, formState: { errors, isDirty, dirtyFields } } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: shop.name, city: shop.city ?? '', address: shop.address ?? '',
      phone: shop.phone ?? '', email: shop.email ?? '', timezone: shop.timezone,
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

  const taken = isAxiosError(update.error) && update.error.response?.data?.code === 'SLUG_TAKEN'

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
        </fieldset>
        <p className="mt-4 text-sm text-slate-600">
          {t('Calendar, hours and reports use the shop time zone.', 'Calendario, orari e statistiche usano il fuso orario del negozio.')}
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <ActionButton type="submit" mutation={update} disabled={!isDirty || update.isPending} className="min-h-11 gap-2">
            <Save size={16} aria-hidden />{t('Save', 'Salva')}
          </ActionButton>
          {isDirty && <Button type="button" variant="ghost" disabled={update.isPending} onClick={() => { reset(); update.reset(); notify(t('Changes discarded', 'Modifiche annullate')) }}>
            {t('Discard changes', 'Annulla modifiche')}
          </Button>}
          {update.isError && <Failure>{taken ? t('This shop name is taken. Choose another.', 'Nome negozio già in uso. Scegline un altro.') : undefined}</Failure>}
        </div>
      </form>
    </div>
  )
}
