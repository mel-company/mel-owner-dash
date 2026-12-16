import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CalendarClock,
  CheckCircle,
  Eye,
  PauseCircle,
  ReceiptText,
  XCircle,
  TriangleAlert,
} from 'lucide-react';
import {
  AlertMessage,
  EmptyState,
  LoadingState,
  MenuItem,
  PageHeader,
  Pagination,
  RowMenu,
  SearchFiltersBar,
  SelectField,
  StatCard,
  StatusPill,
  StoreLogo,
  TableShell,
} from '@/components/dashboard';
import { SubscriptionActions } from '@/components/dashboard/SubscriptionActions';
import {
  systemSubscriptionsService,
  type Subscription,
  type SubscriptionBucket,
  type SubscriptionCounts,
} from '../services/systemSubscriptionsService';
import { apiErrorMessage } from '../services/domainHealthService';
import {
  subscriptionStatusLabel,
  subscriptionStatusTone,
} from '@/utils/subscriptionStatus';

/**
 * The operator's subscription list.
 *
 * There was no such screen. `GET /subscription/system/all`, `/system/search` and
 * the five `PUT /subscription/system/:id/*` routes all existed, worked and were
 * tested; the only surface that touched any of them was a table at the bottom of
 * the plans page which loaded every row on the platform unpaginated, printed the
 * status as a raw English enum, and whose «عرض» button had no `onClick`.
 *
 * Paginated **server-side**, following `Stores.tsx`: the rows are per-store and
 * unbounded, so slicing in memory would mean fetching the platform to show ten
 * of it. The search term and the status filter both go to the server's
 * `/system/all`, so they narrow the whole table and the pager counts what they
 * show — the status filter used to narrow only the page already loaded.
 */
const STATUS_OPTIONS: Array<{ value: 'all' | SubscriptionBucket; label: string }> = [
  { value: 'all', label: 'كل الحالات' },
  { value: 'live', label: 'نشط' },
  { value: 'expired', label: 'منتهي المدة' },
  { value: 'paused', label: 'موقوف مؤقتاً' },
  { value: 'cancelled', label: 'ملغى' },
];

const asBucket = (value: string): SubscriptionBucket | undefined =>
  value === 'live' || value === 'expired' || value === 'paused' || value === 'cancelled'
    ? value
    : undefined;

const Subscriptions = () => {
  const navigate = useNavigate();
  const [rows, setRows] = useState<Subscription[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  /**
   * The term the server has actually been asked about.
   *
   * `search` updates on every keystroke, and the effect below used to depend on
   * it directly — so typing a six-character store name fired six paginated
   * searches, five of them already stale, with no ordering guarantee between
   * the responses.
   */
  const [queryTerm, setQueryTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  /** Platform-wide, from the server — not counted over the loaded page. */
  const [counts, setCounts] = useState<SubscriptionCounts | null>(null);
  /** Which row has its action panel open. One at a time. */
  const [actingOn, setActingOn] = useState<string | null>(null);

  const fetchRows = useCallback(
    async (nextPage: number, limit: number, term: string, status: string) => {
      try {
        setLoading(true);
        setError('');
        const response = await systemSubscriptionsService.getAllSubscriptions({
          page: nextPage,
          limit,
          status: asBucket(status),
          search: term.trim() || undefined,
        });
        setRows(response.data || []);
        setTotal(response.total ?? response.data?.length ?? 0);
        if (response.counts) setCounts(response.counts);
      } catch (err) {
        setError(apiErrorMessage(err, 'فشل في جلب الاشتراكات.'));
        console.error('Error loading subscriptions:', err);
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  // Settles 350ms after the operator stops typing. The timer is cleared on
  // every change, so only the last term is ever requested.
  useEffect(() => {
    const timer = window.setTimeout(() => setQueryTerm(search), 350);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    void fetchRows(page, pageSize, queryTerm, statusFilter);
  }, [fetchRows, page, pageSize, queryTerm, statusFilter]);

  /** The server already filtered; nothing is narrowed here. */
  const visibleRows = rows;

  /**
   * The server's platform-wide buckets. They are disjoint: an ACTIVE row past
   * its term counts as expired only, where the page-counted cards used to put
   * it under both «نشطة» and «منتهية المدة».
   */
  const stats = useMemo(
    () => ({
      live: counts?.live ?? 0,
      paused: counts?.paused ?? 0,
      over: counts?.expired ?? 0,
      all: counts
        ? counts.live + counts.expired + counts.paused + counts.cancelled
        : total,
    }),
    [counts, total],
  );

  const totalPages = Math.max(1, Math.ceil((total || 1) / pageSize));

  if (loading && rows.length === 0) return <LoadingState />;

  return (
    <div className="page-shell text-right" dir="rtl">
      <PageHeader
        title="الاشتراكات"
        description={
          <>
            هناك{' '}
            <span className="font-semibold text-ink">{stats.all} اشتراك</span>{' '}
            على المنصة
          </>
        }
        icon={<ReceiptText className="h-6 w-6" />}
      />

      {error && <AlertMessage>{error}</AlertMessage>}

      <div className="stat-grid grid grid-cols-2 max-md:[&>*:last-child:nth-child(odd)]:col-span-2 gap-4 md:grid-cols-5">
        <StatCard
          title="إجمالي الاشتراكات"
          value={stats.all}
          icon={<ReceiptText />}
          tone="violet"
        />
        {/* Platform totals from the server, so no "في هذه الصفحة" qualifier. */}
        <StatCard
          title="نشطة"
          value={stats.live}
          icon={<CheckCircle />}
          tone="teal"
          sub="مدتها سارية"
        />
        <StatCard
          title="موقوفة مؤقتاً"
          value={stats.paused}
          icon={<PauseCircle />}
          tone="amber"
        />
        {/* Includes terms that have run out but still say ACTIVE, which is the
            normal state while SUBSCRIPTION_AUTO_EXPIRE is off. */}
        <StatCard
          title="منتهية المدة"
          value={stats.over}
          icon={<TriangleAlert />}
          tone="rose"
        />
        {/* The fourth bucket, so the cards add up to the total. A store's own
            status (on إدارة المتاجر) is a different field from its contract's. */}
        <StatCard
          title="ملغاة"
          value={counts?.cancelled ?? 0}
          icon={<XCircle />}
          tone="slate"
          sub="حالة العقد لا المتجر"
        />
      </div>

      <SearchFiltersBar
        search={search}
        onSearchChange={(value) => {
          setSearch(value);
          setPage(1);
        }}
        placeholder="ابحث باسم المتجر"
        filterCount={statusFilter === 'all' ? 0 : 1}
        filterPanel={
          <div className="space-y-3">
            <SelectField
              label="الحالة"
              value={statusFilter}
              options={STATUS_OPTIONS}
              onChange={(value) => {
                setStatusFilter(value);
                // The result set changed, so page 4 may no longer exist.
                setPage(1);
              }}
            />
            {(statusFilter !== 'all' || search) && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  // Cleared immediately as well, so "reset filters" does not
                  // wait out the debounce before the full list comes back.
                  setQueryTerm('');
                  setStatusFilter('all');
                  setPage(1);
                }}
                className="text-xs font-medium text-zinc-500 hover:text-zinc-900"
              >
                مسح الفلاتر
              </button>
            )}
          </div>
        }
      />

      <TableShell
        footer={
          <Pagination
            page={page}
            totalPages={totalPages}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setPage(1);
            }}
          />
        }
      >
        <table className="w-full min-w-[900px]">
          <thead>
            <tr className="border-b border-zinc-100 bg-zinc-50/60 text-sm text-zinc-700">
              <th className="px-5 py-5 text-right">المتجر</th>
              <th className="px-5 py-5 text-right">الخطة</th>
              <th className="px-5 py-5 text-right">الحالة</th>
              <th className="px-5 py-5 text-right">تنتهي في</th>
              <th className="px-5 py-5 text-right">إجراء</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {visibleRows.map((row) => {
              const termIsPast = new Date(row.end_at).getTime() <= Date.now();
              return (
                <tr
                  key={row.id}
                  className="align-top text-sm text-zinc-700 transition hover:bg-zinc-50/70"
                >
                  <td data-card="title" className="px-5 py-4 font-medium text-zinc-950">
                    <span className="flex min-w-0 items-center gap-2.5">
                      <StoreLogo logo={row.store?.logo} />
                      <span className="min-w-0 truncate">{row.store?.name || '—'}</span>
                    </span>
                  </td>
                  <td className="px-5 py-4 font-medium text-zinc-600">
                    {row.plan?.name || '—'}
                  </td>
                  <td className="px-5 py-4">
                    <StatusPill tone={subscriptionStatusTone(row.status)} dot>
                      {subscriptionStatusLabel(row.status)}
                    </StatusPill>
                  </td>
                  <td className="px-5 py-4 font-medium text-zinc-600">
                    <div className="flex flex-col gap-1">
                      <span>{formatDate(row.end_at)}</span>
                      {/* The state the risk panel could not see: the term has
                          passed and nothing has retired the row. */}
                      {termIsPast && row.status === 'ACTIVE' && (
                        <span className="text-xs font-semibold text-orange-500">
                          انتهت المدة ولم تُرحّل بعد
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex flex-col items-end gap-3">
                      <RowMenu>
                        {(close) => (
                          <>
                            <MenuItem
                              icon={<CalendarClock className="h-4 w-4" />}
                              label={
                                actingOn === row.id
                                  ? 'إخفاء الإجراءات'
                                  : 'إدارة الاشتراك'
                              }
                              onClick={() => {
                                setActingOn(
                                  actingOn === row.id ? null : row.id,
                                );
                                close();
                              }}
                            />
                            <MenuItem
                              icon={<Eye className="h-4 w-4" />}
                              label="عرض المتجر"
                              onClick={() => {
                                navigate(`/dashboard/stores/${row.storeId}`);
                                close();
                              }}
                            />
                          </>
                        )}
                      </RowMenu>

                      {actingOn === row.id && (
                        <div className="w-full max-w-md text-right">
                          <SubscriptionActions
                            subscription={row}
                            onDone={() =>
                              fetchRows(page, pageSize, queryTerm, statusFilter)
                            }
                          />
                        </div>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}

            {visibleRows.length === 0 && (
              <tr>
                <td colSpan={5} className="px-5 py-10">
                  <EmptyState
                    title={
                      statusFilter === 'all' && !queryTerm.trim()
                        ? 'لا توجد اشتراكات'
                        : 'لا توجد اشتراكات تطابق البحث أو الحالة'
                    }
                  />
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </TableShell>
    </div>
  );
};

const formatDate = (value?: string | null) => {
  if (!value) return '—';
  const at = new Date(value);
  if (Number.isNaN(at.getTime())) return '—';
  return at.toLocaleDateString('ar-IQ-u-nu-latn', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

export default Subscriptions;
