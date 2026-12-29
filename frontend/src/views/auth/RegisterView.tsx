import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useMutation } from '@tanstack/react-query'
import { useNavigate, Link } from 'react-router-dom'
import { ActionButton } from '@/components/ui/action-button'
import { useNotify } from '@/components/ui/feedback'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PhotoSplit } from '@/components/layout/PhotoSplit'
import photo from '@/views/public/shop/photos/tools.webp'
import api from '@/lib/api'
import { useAuth } from '@/hooks/useAuth'

const registerSchema = z.object({
  email: z.string().email('Email non valida'),
  password: z.string().min(8, 'Minimo 8 caratteri'),
  shopName: z.string().min(2, 'Nome negozio obbligatorio'),
  shopAddress: z.string().trim().min(1, 'Indirizzo obbligatorio').max(300),
  shopCity: z.string().trim().min(2, 'Città obbligatoria').max(100),
  ownerName: z.string().min(2, 'Nome obbligatorio'),
})

type RegisterForm = z.infer<typeof registerSchema>

export default function RegisterView() {
  const navigate = useNavigate()
  const notify = useNotify()
  const { login } = useAuth()

  const { register, handleSubmit, formState: { errors } } = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
  })

  const mutation = useMutation({
    mutationFn: (data: RegisterForm) =>
      api.post<{ token: string }>('/auth/register', data).then(r => r.data),
    onSuccess: ({ token }) => {
      notify('Negozio creato')
      login(token)
      navigate('/owner/dashboard')
    },
  })

  const apiError = mutation.error as { response?: { data?: { code?: string } } } | null
  const errorCode = apiError?.response?.data?.code

  return (
    <PhotoSplit title="Il tuo salone" photo={photo}>
      <h1 className="page-title mb-5">Registra il tuo negozio</h1>
      <form onSubmit={handleSubmit(d => mutation.mutate(d))} className="mt-5 space-y-5">
        <div className="space-y-1">
          <Label htmlFor="ownerName">Il tuo nome</Label>
          <Input id="ownerName" placeholder="Mario Rossi" {...register('ownerName')} />
          {errors.ownerName && <p className="text-red-600 text-xs">{errors.ownerName.message}</p>}
        </div>
        <div className="space-y-1">
          <Label htmlFor="shopName">Nome negozio</Label>
          <Input id="shopName" placeholder="Barberia Mario" {...register('shopName')} />
          {errors.shopName && <p className="text-red-600 text-xs">{errors.shopName.message}</p>}
          {errorCode === 'SLUG_TAKEN' && (
            <p className="text-red-600 text-xs animate-fade-in" role="alert">Nome negozio già in uso, prova con un nome diverso</p>
          )}
        </div>
        <div className="space-y-1">
          <Label htmlFor="shopAddress">Indirizzo del negozio</Label>
          <Input id="shopAddress" autoComplete="street-address" placeholder="Via del Corso 12" {...register('shopAddress')} />
          {errors.shopAddress && <p className="text-red-600 text-xs">{errors.shopAddress.message}</p>}
        </div>
        <div className="space-y-1">
          <Label htmlFor="shopCity">Città</Label>
          <Input id="shopCity" autoComplete="address-level2" placeholder="Roma" {...register('shopCity')} />
          {errors.shopCity && <p className="text-red-600 text-xs">{errors.shopCity.message}</p>}
          <p className="text-xs text-slate-600">Il fuso orario viene calcolato dall’indirizzo del negozio.</p>
          {errorCode === 'ADDRESS_UNRESOLVED' && <p className="text-red-600 text-xs" role="alert">Controlla via e città. Aggiungi il CAP per precisare l’indirizzo.</p>}
          {errorCode === 'GEOCODER_UNAVAILABLE' && <p className="text-red-600 text-xs" role="alert">Verifica dell’indirizzo non disponibile. Riprova tra poco.</p>}
        </div>
        <div className="space-y-1">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" placeholder="owner@barberia.it" {...register('email')} />
          {errors.email && <p className="text-red-600 text-xs">{errors.email.message}</p>}
          {errorCode === 'EMAIL_TAKEN' && <p className="text-red-600 text-xs animate-fade-in" role="alert">Email già in uso</p>}
        </div>
        <div className="space-y-1">
          <Label htmlFor="password">Password</Label>
          <Input id="password" type="password" {...register('password')} />
          {errors.password && <p className="text-red-600 text-xs">{errors.password.message}</p>}
        </div>
        <ActionButton size="lg" type="submit" className="w-full" mutation={mutation}
          pendingLabel={'Registrazione…'} successLabel={'Negozio creato'}>
          {'Crea negozio'}
        </ActionButton>
        <p className="text-center text-slate-500 text-sm">
          Hai già un account?{' '}
          <Link to="/auth/login" className="text-blue-600 hover:underline">Accedi</Link>
        </p>
      </form>
    </PhotoSplit>
  )
}
