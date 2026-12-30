import { Hint } from '@/components/ui/hint'
import { ActionButton } from '@/components/ui/action-button'
import { useNotify } from '@/components/ui/feedback'
import { useState } from 'react'
import { isAxiosError } from 'axios'
import { defaultServiceIcon, ToolIcon } from '@/components/icons/ToolIcon'
import { Pencil, Plus, PowerOff, RotateCcw, Save, Trash2 } from 'lucide-react'
import { useAddService, useBarberServices, useDeleteService, useHardDeleteService, useReactivateService, useUpdateService } from '@/hooks/useServices'
import { euros, Failure, field, Loading, panel, Retry, sectionTitle } from '@/components/layout/StaffUI'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Input } from '@/components/ui/input'
import { t } from '@/lib/i18n'
import type { ApiBarberService, ServiceIcon } from '@/types'

export function ServiceEditor({ barberId }: { barberId: string }) {
  const notify = useNotify()
  const services = useBarberServices(barberId)
  const [editing, setEditing] = useState<ApiBarberService>()
  const [confirm, setConfirm] = useState<{ service: ApiBarberService; permanent: boolean }>()
  const deactivate = useDeleteService(barberId)
  const reactivate = useReactivateService(barberId)
  const remove = useHardDeleteService(barberId)
  const busy = deactivate.isPending || reactivate.isPending || remove.isPending
  const error = deactivate.error || reactivate.error || remove.error
  const hasBookings = isAxiosError(error) && error.response?.data?.code === 'SERVICE_HAS_APPOINTMENTS'

  function resetActions() {
    deactivate.reset()
    reactivate.reset()
    remove.reset()
  }

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[3fr_2fr]">
      <div className="min-w-0 space-y-4">
        {services.isLoading && <Loading />}
        {services.isError && <Retry retry={services.refetch} />}
        {services.data?.length === 0 && <p className={panel}>{t('Add your first service to start taking bookings.', 'Aggiungi il primo servizio per ricevere prenotazioni.')}</p>}
        {error && <Failure>{hasBookings ? t(
          'This service has appointments and cannot be deleted. Deactivate it to stop new bookings.',
          'Questo servizio ha appuntamenti e non può essere eliminato. Disattivalo per bloccare nuove prenotazioni.'
        ) : undefined}</Failure>}
        {[true, false].map(active => {
          const rows = services.data?.filter(s => s.is_active === active)
          if (!rows?.length) return null
          return (
            <section key={String(active)} className={panel}>
              <h2 className={sectionTitle}>{active ? t('Bookable services', 'Servizi prenotabili') : t('Inactive services', 'Servizi disattivati')}</h2>
              <div className="mt-2 divide-y divide-slate-100">
                {rows.map(service => {
                  const { id, name, price, duration_minutes } = service
                  const toggleLabel = active ? t('Deactivate', 'Disattiva') : t('Reactivate', 'Riattiva')
                  if (editing?.id === id) return (
                    <ServiceForm key={id} barberId={barberId} service={editing} close={() => setEditing(undefined)} />
                  )
                  return (
                    <div key={id} className="flex flex-wrap items-center justify-between gap-2 py-3 last:pb-0">
                      <span className="mr-2 text-slate-500"><ToolIcon name={name} icon={service.icon} /></span>
                      <div className="min-w-32 flex-1">
                        <p className="text-lg font-semibold tracking-tight">{name}</p>
                        <p className="text-sm text-slate-600">{duration_minutes} min{price != null && ` · ${euros(price)}`}</p>
                      </div>
                      <div className="ml-auto flex items-center">
                        <Button variant="ghost" className="size-11 p-0" disabled={busy || !!editing}
                          aria-label={`${t('Edit', 'Modifica')} ${name}`} onClick={() => { resetActions(); setEditing(service) }}>
                          <Pencil size={16} aria-hidden />
                        </Button>
                        <ActionButton variant="ghost" className="min-h-11 gap-1 px-2 text-sm"
                          mutation={reactivate.variables === id && !active ? reactivate : undefined}
                          pendingLabel={t('Updating…', 'Aggiornamento…')} disabled={busy || !!editing}
                          aria-label={`${toggleLabel} ${name}`} onClick={() => {
                            resetActions()
                            if (active) setConfirm({ service, permanent: false })
                            else reactivate.mutate(id, { onSuccess: () => notify(t('Service reactivated', 'Servizio riattivato')) })
                          }}>
                          {active ? <PowerOff size={16} aria-hidden /> : <RotateCcw size={16} aria-hidden />}{toggleLabel}
                        </ActionButton>
                        <Button variant="ghost" className="size-11 p-0 text-red-700" disabled={busy || !!editing}
                          aria-label={`${t('Delete permanently', 'Elimina definitivamente')} ${name}`}
                          onClick={() => { resetActions(); setConfirm({ service, permanent: true }) }}>
                          <Trash2 size={16} aria-hidden />
                        </Button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          )
        })}
      </div>
      <ServiceForm barberId={barberId} />
      {confirm && <ConfirmDialog open pending={busy} variant="destructive"
        title={`${confirm.permanent ? t('Delete', 'Eliminare') : t('Deactivate', 'Disattivare')} “${confirm.service.name}”?`}
        description={confirm.permanent ? t('This cannot be undone.', 'Questa azione è irreversibile.') :
          t('Customers will no longer be able to book this service.', 'I clienti non potranno più prenotare questo servizio.')}
        confirmLabel={confirm.permanent ? t('Delete', 'Elimina') : t('Deactivate', 'Disattiva')}
        onCancel={() => setConfirm(undefined)}
        onConfirm={() => {
          const mutation = confirm.permanent ? remove : deactivate
          mutation.mutate(confirm.service.id, {
            onSuccess: () => notify(confirm.permanent ? t('Service deleted', 'Servizio eliminato') : t('Service deactivated', 'Servizio disattivato')),
            onSettled: () => setConfirm(undefined),
          })
        }} />}
    </div>
  )
}

const iconNames: Record<ServiceIcon, string> = {
  scissors: t('Scissors', 'Forbici'),
  clipper: t('Clippers', 'Tagliacapelli'),
  'straight-razor': t('Straight razor', 'Rasoio a mano libera'),
  razor: t('Safety razor', 'Rasoio di sicurezza'),
  comb: t('Comb', 'Pettine'),
  dryer: t('Hair dryer', 'Asciugacapelli'),
  drops: t('Drops', 'Gocce'),
  sparkles: t('Sparkles', 'Scintille'),
}

function ServiceForm({ barberId, service, close }: {
  barberId: string
  service?: ApiBarberService
  close?: () => void
}) {
  const notify = useNotify()
  const add = useAddService(barberId)
  const update = useUpdateService(barberId)
  const mutation = service ? update : add
  const [name, setName] = useState(service?.name ?? '')
  const [icon, setIcon] = useState<ServiceIcon>(service?.icon ?? defaultServiceIcon(service?.name ?? ''))
  const [duration, setDuration] = useState(service?.duration_minutes.toString() ?? '')
  const [price, setPrice] = useState(service?.price ?? '')

  return (
    <form className={service ? 'py-4' : panel} onChange={() => mutation.reset()} onSubmit={event => {
      event.preventDefault()
      const data = { icon, name: name.trim(), duration_minutes: Number(duration), price: price ? Number(price) : undefined }
      if (service) update.mutate({ serviceId: service.id, ...data }, { onSuccess: () => { notify(t('Service saved', 'Servizio salvato')); close?.() } })
      else add.mutate(data, { onSuccess: () => { setName(''); setIcon('scissors'); setDuration(''); setPrice('') } })
    }}>
      <fieldset disabled={mutation.isPending} className="min-w-0 space-y-4">
        <h2 className={sectionTitle}>{service ? t('Edit service', 'Modifica servizio') : t('Add a service', 'Aggiungi servizio')}</h2>
        <label className={field}>
          <span>{t('Service name', 'Nome servizio')}</span>
          <Input required autoFocus={!!service} value={name} onChange={e => setName(e.target.value)} />
        </label>
        <fieldset className={field}>
          <legend className="w-full">{t('Service icon', 'Icona servizio')}
            <span className="float-right text-slate-500">{iconNames[icon]}</span>
          </legend>
          <div className="grid grid-cols-4 gap-2">
            {(Object.keys(iconNames) as ServiceIcon[]).map(key =>
              <Hint key={key} title={iconNames[key]}>
                <label className="cursor-pointer">
                  <input className="peer sr-only" type="radio" name="icon" value={key}
                    aria-label={iconNames[key]} checked={icon === key} onChange={() => setIcon(key)} />
                  <span className="flex h-12 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50 peer-checked:border-blue-600 peer-checked:bg-blue-50 peer-checked:text-blue-600 peer-checked:ring-1 peer-checked:ring-blue-600 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-blue-800">
                    <ToolIcon name={name} icon={key} />
                  </span>
                </label>
              </Hint>
            )}
          </div>
        </fieldset>
        <div className="grid grid-cols-2 gap-3">
          <label className={field}>
            <span>{t('Duration (min)', 'Durata (min)')}</span>
            <Input required type="number" min="1" value={duration} onChange={e => setDuration(e.target.value)} />
          </label>
          <label className={field}>
            <span>{t('Price (€)', 'Prezzo (€)')}</span>
            <Input type="number" step="0.01" min="0.01" required={service?.price != null}
              value={price} onChange={e => setPrice(e.target.value)} />
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ActionButton type="submit" mutation={mutation} successLabel={service ? t('Saved', 'Salvato') : t('Service added', 'Servizio aggiunto')} className="min-h-11 gap-2" disabled={!name.trim() || !duration}>
            {service ? <Save size={16} aria-hidden /> : <Plus size={16} aria-hidden />}
            {service ? t('Save', 'Salva') : t('Add service', 'Aggiungi servizio')}
          </ActionButton>
          {close && <Button type="button" variant="ghost" onClick={close}>{t('Cancel', 'Annulla')}</Button>}
        </div>
        {mutation.isError && <Failure />}
      </fieldset>
    </form>
  )
}
