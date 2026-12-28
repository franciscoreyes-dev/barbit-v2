import { useEffect, useRef } from 'react'
import { NavLink, Outlet, useLocation, useNavigate, useOutletContext } from 'react-router-dom'
import { LogOut, type LucideIcon } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { useMyShop } from '@/hooks/useShops'
import { isDemo } from '@/lib/demo'
import { t } from '@/lib/i18n'
import type { ApiShop } from '@/types'
import { Loading, Retry } from './StaffUI'

interface Item {
  to: string
  label: string
  Icon: LucideIcon
}

export function useStaffShop() {
  return useOutletContext<ApiShop>()
}

export function StaffLayout({ items }: { items: Item[] }) {
  const { logout } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const main = useRef<HTMLElement>(null)
  const shop = useMyShop()

  useEffect(() => {
    main.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [pathname])

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 [overflow-wrap:anywhere] [&_button:focus-visible]:ring-2 [&_button:focus-visible]:ring-blue-600 [&_button:focus-visible]:ring-offset-2 [&_:focus]:scroll-mb-24">
      <div className="border-slate-200 bg-white md:border-b">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 md:py-2 lg:px-8">
          {!isDemo && <span className="text-xl font-extrabold text-blue-700">Barbit</span>}
          <nav aria-label={t('Staff navigation', 'Navigazione staff')}
            className="safe-bottom fixed inset-x-0 bottom-0 z-30 flex border-t border-slate-200 bg-white px-1 md:static md:gap-1 md:border-0 md:px-0">
            {items.map(({ to, label, Icon }) => (
              <NavLink key={to} to={to} className={({ isActive }) =>
                `my-1 flex min-h-14 flex-1 flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-semibold md:my-0 md:min-h-11 md:flex-none md:flex-row md:gap-2 md:px-4 md:text-sm ${isActive ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-50'}`
              }>
                <Icon size={18} aria-hidden />{label}
              </NavLink>
            ))}
          </nav>
          {!isDemo && (
            <button onClick={() => { logout(); navigate('/auth/login', { replace: true }) }}
              className="flex min-h-12 items-center gap-2 text-sm font-medium text-slate-600">
              <LogOut size={16} aria-hidden />{t('Sign out', 'Esci')}
            </button>
          )}
        </div>
      </div>
      <main ref={main} tabIndex={-1} className="mx-auto max-w-7xl px-4 pt-6 pb-[calc(6rem+env(safe-area-inset-bottom))] outline-none md:py-9 lg:px-8">
        {shop.isError && <Retry retry={shop.refetch} />}
        {shop.data ? <Outlet context={shop.data} /> : !shop.isError && <Loading />}
      </main>
    </div>
  )
}
