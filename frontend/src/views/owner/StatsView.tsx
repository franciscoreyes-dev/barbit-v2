import { MotionPanel } from '@/components/ui/motion-panel'
import { useState } from 'react'
import { useShopStats, type ShopStats } from '@/hooks/useShops'
import { useStaffShop } from '@/components/layout/StaffLayout'
import { euros, Loading, PageTitle, panel, Retry, sectionTitle } from '@/components/layout/StaffUI'
import { useBarberFilter } from '@/components/owner/BarberFilterStrip'
import { DateControls, dateLabel, PeriodSwitch } from '@/components/owner/DateControls'
import { weekOf } from '@/components/owner/calendar'
import { locale, shopDay, t } from '@/lib/i18n'

export default function StatsView() {
  const shop = useStaffShop()
  const today = shopDay(shop.timezone)
  const [date, setDate] = useState(today)
  const [week, setWeek] = useState(true)
  const { ids, filter } = useBarberFilter()
  const days = week ? weekOf(date) : [date]
  const stats = useShopStats(shop.id, days[0], days[days.length - 1], ids.length ? ids : undefined)

  return (
    <>
      <PageTitle title={t('Stats', 'Statistiche')} detail={`${shop.name} · ${shop.timezone}`}>
        <PeriodSwitch week={week} onChange={setWeek} />
      </PageTitle>
      <DateControls date={date} today={today} week={week} onChange={setDate} />
      {filter}
      <MotionPanel position={date + Number(week)} loading={stats.isLoading} filter={ids.join()}>
        {stats.isLoading && <Loading />}
        {stats.isError ? <Retry retry={stats.refetch} /> : stats.data && <Report stats={stats.data} days={days} />}
      </MotionPanel>
    </>
  )
}

function Report({ stats, days }: { stats: ShopStats; days: string[] }) {
  const [adjust, setAdjust] = useState(false)
  const empty = stats.totalConfirmed + stats.totalCompleted + stats.totalCancelled + stats.totalNoShow === 0
  const rate = stats.noShowRate.toLocaleString(locale) + '%'
  const byDay = new Map(stats.appointmentsPerDay.map(row => [row.date, row.count]))
  const counts = [
    [t('Confirmed', 'Confermati'), stats.totalConfirmed],
    [t('Completed', 'Completati'), stats.totalCompleted],
    [t('No-shows', 'Assenti'), stats.totalNoShow],
    [t('Cancelled', 'Annullati'), stats.totalCancelled],
  ]

  return (
    <div className="space-y-4 tabular-nums">
      {empty && <p role="status" className={panel}>{t('No appointments in this period. Try a different date or filter.',
        'Nessun appuntamento nel periodo. Prova un’altra data o cambia filtro.')}</p>}
      <dl className="surface grid grid-cols-2 gap-y-4 sm:grid-cols-4">
        {counts.map(([label, count]) => (
          <div className="pl-4 first:pl-0 even:border-l border-slate-200 max-sm:odd:pl-0 sm:not-first:border-l" key={label}>
            <dt className="text-sm font-medium text-slate-600">{label}</dt>
            <dd className="mt-1 text-3xl font-semibold tracking-tight">{count}</dd>
          </div>
        ))}
      </dl>
      <div className="grid gap-4 md:grid-cols-2">
        <section className="revenue-card min-w-0 rounded-2xl bg-blue-600 p-6 text-white">
          <h2 className="text-lg font-medium">{t('Revenue', 'Incasso')}</h2>
          <p className="my-2 text-4xl font-semibold tracking-tight">{euros(stats.revenue)}</p>
          <p className="text-sm">{t('Completed appointments only', 'Solo appuntamenti completati')}</p>
        </section>
        <section className={panel}>
          <h2 className="text-lg font-medium">{t('Expected revenue', 'Incasso previsto')}</h2>
          <p className="my-2 text-4xl font-semibold tracking-tight">{euros(stats.expectedRevenue)}</p>
          <p className="text-sm text-slate-600">{t('Confirmed appointments only', 'Solo appuntamenti confermati')}</p>
          <label className="mt-2 flex min-h-11 cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" checked={adjust} onChange={e => setAdjust(e.target.checked)} className="size-5 shrink-0 accent-blue-600" />
            {t('Estimate after no-shows', 'Stima al netto delle assenze')} ({rate})
          </label>
          {adjust && <output className="text-lg font-semibold text-blue-700">
            {euros(stats.expectedRevenue * (1 - stats.noShowRate / 100))}
          </output>}
        </section>
        {!empty && days.length > 1 && <Breakdown title={t('Bookings by day', 'Appuntamenti per giorno')} label={t('Day', 'Giorno')}
          rows={days.map(day => ({ name: dateLabel(day, { weekday: 'short', day: 'numeric' }), count: byDay.get(day) ?? 0 }))} />}
        <Breakdown title={t('Busiest hours', 'Ore più frequentate')} label={t('Hour', 'Ora')}
          rows={stats.busiestHours.map(row => ({ name: String(row.hour).padStart(2, '0') + ':00', count: row.count }))} />
        <Breakdown title={t('Services', 'Servizi')} label={t('Service', 'Servizio')} rows={stats.serviceBreakdown} />
        <Breakdown title={t('Barbers', 'Barbieri')} label={t('Barber', 'Barbiere')} rows={stats.barberBreakdown} />
        <section className={panel}>
          <h2 className="text-lg font-medium">{t('No-show rate', 'Tasso di assenza')}</h2>
          <p className="my-2 text-3xl font-semibold tracking-tight">{rate}</p>
          <p className="text-sm text-slate-600">{t('No-shows divided by completed appointments plus no-shows.',
            'Assenze divise per la somma di appuntamenti completati e assenze.')}</p>
        </section>
        <section className={panel}>
          <h2 className="text-lg font-medium">{t('Bookings per barber', 'Appuntamenti per barbiere')}</h2>
          <p className="my-2 text-3xl font-semibold tracking-tight">{stats.avgBookingsPerBarber.toLocaleString(locale)}</p>
          <p className="text-sm text-slate-600">{t('Average for this period', 'Media del periodo')}</p>
        </section>
      </div>
    </div>
  )
}

function Breakdown({ title, label, rows }: {
  title: string
  label: string
  rows: { name: string; count: number; revenue?: number }[]
}) {
  if (!rows.length) return null
  const max = Math.max(1, ...rows.map(row => row.count))
  const revenue = rows[0].revenue != null
  return (
    <section className={panel}>
      <h2 className={sectionTitle}>{title}</h2>
      <table className="mt-3 w-full table-fixed text-left text-sm">
        <caption className="sr-only">{title}</caption>
        <thead className="text-xs text-slate-600">
          <tr>
            <th scope="col" className="py-2">{label}</th>
            <th scope="col" className="text-right">{t('Bookings', 'Appuntamenti')}</th>
            {revenue && <th scope="col" className="text-right">{t('Revenue', 'Incasso')}</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index} className="border-t border-slate-100">
              <th scope="row" className="py-3 pr-2 font-semibold">{row.name}</th>
              <td>
                <div className="flex items-center justify-end gap-2">
                  <div aria-hidden className="h-2 flex-1 rounded-full bg-slate-100">
                    <div className="animate-grow-right h-full rounded-full bg-blue-600" style={{ width: `${100 * row.count / max}%` }} />
                  </div>
                  {row.count}
                </div>
              </td>
              {revenue && <td className="text-right font-semibold text-blue-700">{euros(row.revenue ?? 0)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
