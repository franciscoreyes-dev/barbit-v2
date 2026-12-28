import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, Power, PowerOff, Send, UserMinus } from 'lucide-react'
import { useShopBarbers, useInviteBarber, useUpdateBarber, useDeleteBarber } from '@/hooks/useBarbers'
import { useStaffShop } from '@/components/layout/StaffLayout'
import { Failure, field, Loading, PageTitle, panel, Retry, Saved, sectionTitle } from '@/components/layout/StaffUI'
import { BarberAvatar } from '@/components/ui/barber-avatar'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Input } from '@/components/ui/input'
import { isDemo } from '@/lib/demo'
import { t } from '@/lib/i18n'
import type { ApiBarber } from '@/types'

export default function BarbersView() {
  const shop = useStaffShop()
  const barbers = useShopBarbers(shop.id)
  return (
    <div className="mx-auto max-w-5xl">
      <PageTitle title={t('Barbers', 'Barbieri')} detail={shop.name} />
      <div className="grid items-start gap-5 lg:grid-cols-[3fr_2fr]">
        <div className="min-w-0 space-y-3">
          {barbers.isLoading && <Loading />}
          {barbers.isError && <Retry retry={barbers.refetch} />}
          {barbers.data?.length === 0 && <p className={panel}>{t('Invite your first barber to join the shop.', 'Invita il primo barbiere nel negozio.')}</p>}
          {barbers.data?.map(barber => <BarberRow key={barber.id} barber={barber} />)}
        </div>
        <Invite />
      </div>
    </div>
  )
}

function BarberRow({ barber }: { barber: ApiBarber }) {
  const shop = useStaffShop()
  const update = useUpdateBarber(shop.id)
  const remove = useDeleteBarber(shop.id)
  const [confirm, setConfirm] = useState(false)
  const { id, name, is_active } = barber
  const toggle = is_active ? t('Deactivate', 'Disattiva') : t('Activate', 'Attiva')
  const busy = update.isPending || remove.isPending
  return (
    <article aria-label={name} className={panel}>
      <div className="flex items-center gap-3">
        <BarberAvatar name={name} size="lg" />
        <div className="min-w-0">
          <h2 className={sectionTitle}>{name}</h2>
          <p className={`text-sm font-semibold ${is_active ? 'text-blue-700' : 'text-slate-600'}`}>
            {is_active ? t('Active', 'Attivo') : t('Inactive', 'Inattivo')}
          </p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Link to={`/owner/barbers/${id}`} aria-label={`${t('Manage', 'Gestisci')} ${name}`}
          className="inline-flex min-h-11 flex-1 items-center justify-center gap-1 rounded-lg bg-blue-600 px-2 text-sm font-semibold text-white hover:bg-blue-700">
          {t('Manage', 'Gestisci')}<ArrowUpRight size={16} aria-hidden />
        </Link>
        <Button variant="outline" className="min-h-11 gap-1 px-2" aria-label={`${toggle} ${name}`} disabled={busy}
          onClick={() => { remove.reset(); update.mutate({ id, is_active: !is_active }) }}>
          {is_active ? <PowerOff size={16} aria-hidden /> : <Power size={16} aria-hidden />}{toggle}
        </Button>
        {is_active && <Button variant="ghost" className="size-11 p-0 text-[#99452e]" disabled={busy}
          aria-label={`${t('Remove', 'Rimuovi')} ${name}`} onClick={() => setConfirm(true)}>
          <UserMinus size={17} aria-hidden />
        </Button>}
      </div>
      {(update.isError || remove.isError) && <Failure />}
      {confirm && <ConfirmDialog open variant="destructive" title={`${t('Remove', 'Rimuovere')} ${name}?`}
        description={t('This deactivates the profile and stops new bookings.', 'Il profilo verrà disattivato e non potrà ricevere nuove prenotazioni.')}
        confirmLabel={t('Remove', 'Rimuovi')} onCancel={() => setConfirm(false)}
        onConfirm={() => { update.reset(); remove.mutate(id); setConfirm(false) }} />}
    </article>
  )
}

function Invite() {
  const invite = useInviteBarber()
  const [email, setEmail] = useState('')
  return (
    <form className={panel + ' space-y-4'} onSubmit={event => {
      event.preventDefault()
      invite.mutate({ email: email.trim() }, { onSuccess: () => setEmail('') })
    }}>
      <h2 className={sectionTitle}>{t('Invite a barber', 'Invita un barbiere')}</h2>
      <label className={field}>
        <span>{t('Barber email', 'Email del barbiere')}</span>
        <Input id="invite-email" type="email" placeholder={isDemo ? 'alex@example.test' : undefined}
          autoComplete={isDemo ? 'off' : 'email'} required value={email} disabled={invite.isPending}
          onChange={e => { setEmail(e.target.value); invite.reset() }} />
      </label>
      {isDemo && <p className="text-sm text-slate-600">{t(
        'Use a fictional address like alex@example.test. Invitations appear in the demo inbox.',
        'Usa un indirizzo fittizio come alex@example.test. Troverai l’invito nella posta della demo.'
      )}</p>}
      <Button type="submit" className="min-h-11 gap-2" disabled={!email.trim() || invite.isPending}>
        <Send size={16} aria-hidden />{invite.isPending ? t('Sending…', 'Invio…') : t('Invite', 'Invita')}
      </Button>
      {invite.isSuccess && <Saved>{isDemo ? t('Invitation ready in the demo inbox.', 'Invito disponibile nella posta della demo.') :
        t('Invitation sent.', 'Invito inviato.')}</Saved>}
      {invite.isError && <Failure>{t('Unable to invite this address. Check the email and try again.',
        'Invito non riuscito. Controlla l’indirizzo email e riprova.')}</Failure>}
    </form>
  )
}
