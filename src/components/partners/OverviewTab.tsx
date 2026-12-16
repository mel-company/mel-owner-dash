import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ArrowLeft, Handshake } from 'lucide-react';
import { AlertMessage, Panel, ShareRow, EmptyState, SectionSkeleton } from '@/components/dashboard';
import { UserAvatar } from '@/components/UserAvatar';
import { errorMessage, fmt, money, partnersService, thisMonth, PARTNER_TYPE_LABEL, type Overview, type Partner } from '@/services/partnersService';
import { MonthPicker, SummaryStrip } from './shared';

type Jump = 'partners' | 'alerts' | 'statements' | 'entries';

/**
 * This month at a glance: the merchant funnel, where commission money stands,
 * who is bringing merchants in, and what needs a decision.
 */
export const OverviewTab = ({ partners = [], onOpen }: { partners?: Partner[]; onOpen?: (tab: Jump) => void }) => {
  const [month, setMonth] = useState(thisMonth);
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    partnersService.overview(month).then(setData).catch((err) => setError(errorMessage(err, 'تعذر التحميل')));
  }, [month]);

  const m = data?.money ?? {};
  const stages = useMemo(
    () => [
      { label: 'معلّقة', value: m.PENDING ?? 0, color: '#a1a1aa' },
      { label: 'قيد المراجعة', value: m.UNDER_REVIEW ?? 0, color: '#eb6834' },
      { label: 'معتمدة', value: m.APPROVED ?? 0, color: '#2a78d6' },
      { label: 'في كشوف', value: (m.AVAILABLE ?? 0) + (m.PROCESSING ?? 0), color: '#2a78d6' },
      { label: 'مدفوعة', value: m.PAID ?? 0, color: '#1baf7a' },
      { label: 'مسترجعة', value: m.REVERSED ?? 0, color: '#d4d4d8' },
    ],
    [m.PENDING, m.UNDER_REVIEW, m.APPROVED, m.AVAILABLE, m.PROCESSING, m.PAID, m.REVERSED],
  );
  const moneyTotal = stages.reduce((sum, s) => sum + s.value, 0);
  const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);

  const top = [...partners].sort((a, b) => b.merchants - a.merchants).slice(0, 5);
  const topMax = Math.max(1, ...top.map((p) => p.merchants));

  return (
    <div className="space-y-4">
      <MonthPicker month={month} onChange={setMonth} />
      {error && <AlertMessage>{error}</AlertMessage>}
      {!data && !error && <SectionSkeleton stats={5} panels={2} />}
      {data && (
        <>
          <SummaryStrip
            items={[
              // Each figure says its period: partners are a count now, merchants
              // follow the month picker, money is every month.
              { label: 'شركاء فعّالون', value: fmt(data.partners), sub: 'الآن' },
              { label: 'تجار سجّلوا', value: fmt(data.merchants.registered), sub: 'الشهر المختار' },
              { label: 'متاجر فعّالة', value: fmt(data.merchants.activated), sub: 'الشهر المختار' },
              { label: 'أول دفع', value: fmt(data.merchants.paid), sub: 'الشهر المختار' },
              { label: 'عمولات مدفوعة', value: money(m.PAID ?? 0), sub: 'كل الأشهر' },
            ]}
          />

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Panel
              title="رحلة التجار في الشهر المختار"
              description={data.merchants.registered ? 'من التسجيل إلى أول دفعة اشتراك' : 'لا توجد عينة: لم يسجّل تاجر عبر الشركاء في هذا الشهر'}
            >
              <ul className="space-y-5">
                <ShareRow label="سجّلوا عبر الشركاء" value={fmt(data.merchants.registered)} share={100} />
                <ShareRow
                  label="فعّلوا متاجرهم (3 منتجات)"
                  value={fmt(data.merchants.activated)}
                  sub={`${pct(data.merchants.activated, data.merchants.registered)}%`}
                  share={pct(data.merchants.activated, data.merchants.registered)}
                />
                <ShareRow
                  label="دفعوا أول اشتراك"
                  value={fmt(data.merchants.paid)}
                  sub={`${pct(data.merchants.paid, data.merchants.registered)}%`}
                  share={pct(data.merchants.paid, data.merchants.registered)}
                  color="#1baf7a"
                />
              </ul>
              <dl className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-zinc-100 bg-zinc-100 text-center">
                <div className="bg-white px-3 py-3">
                  <dt className="text-xs text-zinc-500">متوسط التجار لكل شريك</dt>
                  <dd className="mt-1 text-lg font-semibold tabular-nums text-ink">{data.partners ? (data.merchants.registered / data.partners).toFixed(1) : '—'}</dd>
                </div>
                <div className="bg-white px-3 py-3">
                  <dt className="text-xs text-zinc-500">من التفعيل إلى الدفع</dt>
                  <dd className="mt-1 text-lg font-semibold tabular-nums text-ink">{pct(data.merchants.paid, data.merchants.activated)}%</dd>
                </div>
              </dl>
            </Panel>

            <Panel title="العمولات حسب المرحلة" description={`كل الأشهر · المجموع ${money(moneyTotal)}`}>
              <ul className="space-y-4">
                {stages.map((s) => (
                  <ShareRow key={s.label} label={s.label} value={money(s.value)} sub={`${pct(s.value, moneyTotal)}%`} share={pct(s.value, moneyTotal)} color={s.color} />
                ))}
              </ul>
            </Panel>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Panel
              title="أكثر الشركاء جلباً للتجار"
              className="lg:col-span-2"
              action={onOpen && <JumpLink onClick={() => onOpen('partners')}>كل الشركاء</JumpLink>}
            >
              {top.length === 0 ? (
                <EmptyState compact kind="people" icon={Handshake} title="لا يوجد شركاء بعد" />
              ) : (
                <ul className="divide-y divide-zinc-100">
                  {top.map((p) => (
                    <li key={p.id} className="flex items-center gap-3 py-2.5">
                      <UserAvatar team seed={p.id} className="size-8" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-3">
                          <p className="truncate text-sm font-medium text-ink"><bdi>{p.name}</bdi></p>
                          <p className="shrink-0 text-sm tabular-nums text-ink">{fmt(p.merchants)} <span className="text-xs text-zinc-400">تاجر</span></p>
                        </div>
                        <div className="mt-1 flex items-center gap-3">
                          <span className="shrink-0 text-xs text-zinc-500">{PARTNER_TYPE_LABEL[p.type]}</span>
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-100">
                            <div className="h-full rounded-full bg-[#2a78d6]" style={{ width: `${(p.merchants / topMax) * 100}%` }} />
                          </div>
                          <span className="hidden shrink-0 text-xs tabular-nums text-zinc-500 sm:inline">مدفوع {money(p.paid)}</span>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>

            <Panel title="يحتاج إجراء">
              <ul className="space-y-2">
                <ActionRow label="تنبيهات مفتوحة" count={data.openAlerts} tone="bad" onClick={onOpen && (() => onOpen('alerts'))} />
                <ActionRow label="كشوف تنتظر اعتماداً أو دفعاً" count={data.statementsToHandle} tone="warn" onClick={onOpen && (() => onOpen('statements'))} />
                <ActionRow label="عمولات قيد المراجعة" count={m.UNDER_REVIEW ? money(m.UNDER_REVIEW) : 0} tone="warn" onClick={onOpen && (() => onOpen('entries'))} />
              </ul>
            </Panel>
          </div>
        </>
      )}
    </div>
  );
};

const JumpLink = ({ onClick, children }: { onClick: () => void; children: ReactNode }) => (
  <button type="button" onClick={onClick} className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-zinc-500 hover:text-ink">
    {children}
    <ArrowLeft className="size-3.5" strokeWidth={1.75} />
  </button>
);

const ActionRow = ({ label, count, tone, onClick }: { label: string; count: number | string; tone: 'bad' | 'warn'; onClick?: () => void }) => {
  const live = count !== 0;
  return (
    <li>
      <button
        type="button"
        disabled={!onClick}
        onClick={onClick}
        className="flex w-full items-center gap-3 rounded-xl border border-zinc-100 px-3 py-2.5 text-start transition hover:bg-zinc-50"
      >
        <span className={`size-1.5 shrink-0 rounded-full ${!live ? 'bg-zinc-300' : tone === 'bad' ? 'bg-red-500' : 'bg-amber-500'}`} />
        <span className="flex-1 text-sm text-zinc-700">{label}</span>
        <span className="text-sm font-semibold tabular-nums text-ink">{typeof count === 'number' ? fmt(count) : count}</span>
        {onClick && <ArrowLeft className="size-3.5 text-zinc-400" strokeWidth={1.75} />}
      </button>
    </li>
  );
};
