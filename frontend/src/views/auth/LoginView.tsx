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
import { getStoredUser } from '@/lib/auth'

const loginSchema = z.object({
  email: z.string().email('Email non valida'),
  password: z.string().min(1, 'Password obbligatoria'),
})

type LoginForm = z.infer<typeof loginSchema>

export default function LoginView() {
  const navigate = useNavigate()
  const notify = useNotify()
  const { login } = useAuth()

  const { register, handleSubmit, formState: { errors } } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
  })

  const mutation = useMutation({
    mutationFn: (data: LoginForm) =>
      api.post<{ token: string }>('/auth/login', data).then(r => r.data),
    onSuccess: ({ token }) => {
      notify('Accesso effettuato')
      login(token)
      const stored = getStoredUser()
      navigate(stored?.role === 'barber' ? '/barber/calendar' : '/owner/dashboard')
    },
  })

  return (
    <PhotoSplit title="Accesso staff" photo={photo}>
      <h1 className="page-title mb-5">Accedi a Barbit</h1>
      <form onSubmit={handleSubmit(d => mutation.mutate(d))} className="mt-5 space-y-5">
        <div className="space-y-1">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" placeholder="owner@barberia.it" {...register('email')} />
          {errors.email && <p className="text-red-600 text-xs">{errors.email.message}</p>}
        </div>
        <div className="space-y-1">
          <Label htmlFor="password">Password</Label>
          <Input id="password" type="password" {...register('password')} />
          {errors.password && <p className="text-red-600 text-xs">{errors.password.message}</p>}
        </div>
        {mutation.error && (
          <p className="text-red-600 text-sm animate-fade-in" role="alert">Credenziali non valide</p>
        )}
        <ActionButton size="lg" type="submit" className="w-full" mutation={mutation}
          pendingLabel={'Accesso in corso…'} successLabel={'Accesso effettuato'}>
          {'Accedi'}
        </ActionButton>
        <p className="text-center text-slate-500 text-sm">
          Nessun account?{' '}
          <Link to="/auth/register" className="text-blue-600 hover:underline">Registra il tuo negozio</Link>
        </p>
      </form>
    </PhotoSplit>
  )
}
