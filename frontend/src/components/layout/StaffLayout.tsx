import { StaffNavigation } from './MobileDock'
import { useEffect, useRef } from 'react'
import { NavLink, Outlet, useLocation, useOutletContext } from 'react-router-dom'
import type { LucideIcon } from 'lucide-react'
import { useMyShop } from '@/hooks/useShops'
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
  const { pathname } = useLocation()
  const main = useRef<HTMLElement>(null)
  const shop = useMyShop()

  useEffect(() => {
    main.current?.focus({ preventScroll: true })
  }, [pathname])

  return (
    <div>
      <StaffNavigation>
        <div className="staff-menu border-slate-200 bg-[var(--paper)] md:border-b">
          <div className="frame-width flex items-center justify-between md:py-2">
            <nav aria-label={t('Staff navigation', 'Navigazione staff')}
              className="safe-bottom flex w-full border-t border-slate-200 bg-white px-1 md:bg-transparent md:gap-1 md:border-0 md:px-0">
              {items.map(({ to, label, Icon }) => (
                <NavLink key={to} to={to} className={({ isActive }) =>
                  `my-1 flex min-h-14 flex-1 flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-medium md:my-0 md:min-h-11 md:flex-none md:flex-row md:gap-2 md:px-3 md:text-sm ${isActive ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-50'}`
                }>
                  <Icon size={18} aria-hidden />{label}
                </NavLink>
              ))}
            </nav>
          </div>
        </div>
      </StaffNavigation>
      <main ref={main} tabIndex={-1} className="frame-width py-6 outline-none md:py-10">
        {shop.isError && <Retry retry={shop.refetch} />}
        {shop.data ? <Outlet context={shop.data} /> : !shop.isError && <Loading />}
      </main>
    </div>
  )
}
