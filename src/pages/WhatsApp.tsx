import { Fragment, useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Bot, ExternalLink, KeyRound, MessageCircle, RefreshCw, Reply, Send } from 'lucide-react';
import {
  AlertMessage,
  EmptyState,
  FormField,
  IconMark,
  LoadingState,
  PageHeader,
  Pagination,
  SearchFiltersBar,
  SecondaryActionButton,
  Segmented,
  SelectField,
  SideDrawer,
  DrawerForm,
  DrawerFooter,
  StatStrip,
  StatusPill,
  TableShell,
  TableSkeleton,
  type StatusTone,
} from '@/components/dashboard';
import { useModalClose } from '@/components/dashboard/modal-state';
import { UserAvatar } from '@/components/UserAvatar';
import { cn } from '@/lib/utils';
import {
  whatsappService,
  type WhatsAppTemplate,
  type WhatsAppTemplates,
  type WhatsAppBalances,
  type WhatsAppMessage,
} from '../services/whatsappService';
import { WaridCodes, WaridCredit, WaridKeyDrawer } from './WhatsAppWarid';
import { useAuth } from '@/contexts/AuthContext';
import { hasFullAccess } from '@/lib/permissions';

/**
 * «رسائل واتساب»: every WhatsApp template on Mel's Warid channel with its
 * Meta review status, and a test send of any approved one to a number. The
 * templates themselves are made and edited on Warid. This page will grow the
 * merchant automations (welcome, nudges) as more tabs.
 */

const STATUS: Record<string, { label: string; tone: StatusTone }> = {
  APPROVED: { label: 'معتمد', tone: 'green' },
  PENDING: { label: 'قيد مراجعة ميتا', tone: 'amber' },
  PAUSED: { label: 'موقوف مؤقتاً', tone: 'amber' },
  REJECTED: { label: 'مرفوض', tone: 'red' },
  DISABLED: { label: 'معطّل', tone: 'red' },
};

const CATEGORY: Record<string, string> = {
  MARKETING: 'تسويقية',
  UTILITY: 'خدمية',
  AUTHENTICATION: 'رمز تحقق',
};

const REASON: Record<string, string> = {
  not_set_up: 'لم يُربط وارد بعد. يربطه المالك أو المدير مرة واحدة من زر «ربط وارد».',
  no_permission: 'مفتاح وارد المحفوظ لا يملك صلاحية قراءة القوالب أو إرسال الرسائل.',
  template_missing: 'القالب لم يعد موجوداً على وارد.',
  template_not_approved: 'القالب غير معتمد من ميتا بعد.',
  bad_params: 'عدد المتغيرات لا يطابق القالب.',
  no_credit: 'نفد رصيد وارد.',
  no_phone: 'الرقم غير صالح.',
  template_pending: 'القالب غير معتمد من ميتا بعد.',
  template_rejected: 'رفضت ميتا القالب.',
  failed: 'تعذر الإرسال، حاول مرة أخرى.',
};

const LIMIT: Record<string, string> = {
  TIER_50: '50',
  TIER_250: '250',
  TIER_1K: '1,000',
  TIER_10K: '10,000',
  TIER_100K: '100,000',
  TIER_UNLIMITED: 'غير محدود',
};

const QUALITY: Record<string, string> = { GREEN: 'جودة الرقم عالية', YELLOW: 'جودة الرقم متوسطة', RED: 'جودة الرقم منخفضة' };

const PART: Record<string, string> = { body: 'في النص', header: 'في العنوان', button: 'في رابط الزر' };

/** Below this OTPIQ credit (about 25 codes) the tile turns red. */
const OTPIQ_LOW_IQD = 5000;

const LAST_PHONE_KEY = 'mel-admin:whatsapp-test-phone';

const errorMessage = (err: unknown, fallback: string) => {
  const message = (err as { response?: { data?: { message?: string | string[] } } })?.response?.data?.message;
  if (Array.isArray(message)) return message[0] ?? fallback;
  return message || fallback;
};

const dateTime = (iso: string) =>
  new Date(iso).toLocaleString('ar-IQ-u-nu-latn', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Baghdad' });

/** `+9647701234567` → `0770 123 4567`; other countries stay as they are. */
const formatPhone = (phone?: string | null) => {
  if (!phone) return '—';
  if (!phone.startsWith('+964')) return phone;
  const local = phone.replace(/^\+964/, '0');
  return local.length === 11 ? `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}` : phone;
};

/** The body's first line without WhatsApp's *bold* marks, for the table. */
const firstLine = (body: string) => body.split('\n').find((line) => line.trim())?.replace(/[*_~]/g, '').trim() ?? '';

/** Fills `{{n}}` with the typed values (or keeps the blank) and draws *bold*. */
const renderText = (text: string, values: Record<string, string>): ReactNode[] =>
  text.split(/(\{\{\d+\}\}|\*[^*\n]+\*)/g).map((piece, index) => {
    const blank = /^\{\{(\d+)\}\}$/.exec(piece);
    if (blank) {
      const value = values[blank[1]]?.trim();
      return (
        <span key={index} className={cn('rounded px-0.5', value ? 'bg-emerald-100/70 text-zinc-900' : 'bg-amber-100 text-amber-800')}>
          {value || piece}
        </span>
      );
    }
    if (/^\*[^*\n]+\*$/.test(piece)) return <strong key={index} className="font-semibold">{piece.slice(1, -1)}</strong>;
    return <Fragment key={index}>{piece}</Fragment>;
  });

type Tab = 'templates' | 'messages' | 'codes' | 'credit';

const WhatsApp = () => {
  const [tab, setTab] = useState<Tab>('templates');
  const [data, setData] = useState<WhatsAppTemplates | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [category, setCategory] = useState('all');
  const [open, setOpen] = useState<WhatsAppTemplate | null>(null);
  const [testsVersion, setTestsVersion] = useState(0);
  const [keyOpen, setKeyOpen] = useState(false);
  const { user } = useAuth();
  /** Warid's key is set once (like the Warid inbox app), then locked. */
  const [keySaved, setKeySaved] = useState(true);
  const canSetKey = hasFullAccess(user?.role) && !keySaved;

  useEffect(() => {
    whatsappService
      .waridKey()
      .then((s) => setKeySaved(s.saved))
      .catch(() => setKeySaved(true));
  }, []);

  const load = useCallback(async () => {
    setError('');
    try {
      setData(await whatsappService.templates());
    } catch (err) {
      setError(errorMessage(err, 'تعذر تحميل القوالب من وارد'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const templates = useMemo(() => data?.templates ?? [], [data]);
  const counts = useMemo(() => {
    const by = (list: string[]) => templates.filter((t) => list.includes(t.status)).length;
    return { approved: by(['APPROVED']), pending: by(['PENDING']), blocked: by(['REJECTED', 'PAUSED', 'DISABLED']) };
  }, [templates]);

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return templates.filter(
      (t) =>
        (status === 'all' || t.status === status) &&
        (category === 'all' || t.category === category) &&
        (!term || t.name.toLowerCase().includes(term) || t.body.toLowerCase().includes(term)),
    );
  }, [templates, search, status, category]);

  if (loading) return <LoadingState />;

  const channel = data?.channel;
  const limit = channel?.limit ? LIMIT[channel.limit] ?? channel.limit.replace('TIER_', '') : '—';

  return (
    <div className="page-shell space-y-6 text-right" dir="rtl">
      <PageHeader
        title="رسائل واتساب"
        description="قوالب واتساب على رقم ميل في وارد. اختر قالباً معتمداً واملأ متغيراته وأرسل تجربة لأي رقم."
        icon={<MessageCircle className="h-5 w-5" />}
        action={
          <div className="flex gap-2 max-sm:w-full max-sm:[&>*]:flex-1">
            {canSetKey && (
              <SecondaryActionButton onClick={() => setKeyOpen(true)}>
                <KeyRound />
                ربط وارد
              </SecondaryActionButton>
            )}
            <SecondaryActionButton
              onClick={() => {
                setRefreshing(true);
                void load();
                setTestsVersion((v) => v + 1);
              }}
            >
              <RefreshCw className={cn(refreshing && 'animate-spin')} />
              تحديث
            </SecondaryActionButton>
          </div>
        }
      />

      {error && <AlertMessage>{error}</AlertMessage>}

      <Segmented
        options={[
          { key: 'templates', label: 'القوالب' },
          { key: 'messages', label: 'سجل الرسائل' },
          { key: 'codes', label: 'رموز وارد' },
          { key: 'credit', label: 'حركة رصيد وارد' },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === 'templates' && (
        <>
          {data && !data.ready ? (
            <TableShell>
              <EmptyState
                kind="chat"
                icon={MessageCircle}
                title="لا يمكن قراءة القوالب من وارد"
                hint={data.reason ? REASON[data.reason] : undefined}
                action={
                  canSetKey && data.reason === 'not_set_up' ? (
                    <SecondaryActionButton onClick={() => setKeyOpen(true)}>
                      <KeyRound />
                      ربط وارد
                    </SecondaryActionButton>
                  ) : undefined
                }
              />
            </TableShell>
          ) : (
            <>
              <StatStrip
                cols={4}
                items={[
                  { label: 'قوالب معتمدة', value: counts.approved, sub: `من ${templates.length} قالب` },
                  { label: 'قيد مراجعة ميتا', value: counts.pending, sub: 'لا تُرسل حتى تُعتمد' },
                  { label: 'مرفوضة أو موقوفة', value: counts.blocked, sub: 'تُعدَّل من وارد' },
                  {
                    label: 'حد الإرسال اليومي',
                    value: limit,
                    sub: channel?.quality ? `${QUALITY[channel.quality] ?? channel.quality} · أرقام جديدة في اليوم` : 'أرقام جديدة في اليوم',
                  },
                ]}
              />

              <SearchFiltersBar
                search={search}
                onSearchChange={setSearch}
                placeholder="ابحث باسم القالب أو نصه"
                filterCount={(status === 'all' ? 0 : 1) + (category === 'all' ? 0 : 1)}
                filterPanel={
                  <div className="space-y-3">
                    <SelectField
                      label="الحالة"
                      value={status}
                      options={[{ value: 'all', label: 'كل الحالات' }, ...Object.entries(STATUS).map(([value, s]) => ({ value, label: s.label }))]}
                      onChange={setStatus}
                    />
                    <SelectField
                      label="الفئة"
                      value={category}
                      options={[{ value: 'all', label: 'كل الفئات' }, ...Object.entries(CATEGORY).map(([value, label]) => ({ value, label }))]}
                      onChange={setCategory}
                    />
                    {(status !== 'all' || category !== 'all') && (
                      <button
                        type="button"
                        onClick={() => {
                          setStatus('all');
                          setCategory('all');
                        }}
                        className="text-xs font-medium text-zinc-500 hover:text-zinc-900"
                      >
                        مسح الفلاتر
                      </button>
                    )}
                  </div>
                }
              />

              <TableShell>
                {visible.length === 0 ? (
                  <EmptyState
                    kind="chat"
                    icon={MessageCircle}
                    title={templates.length === 0 ? 'لا توجد قوالب على رقم ميل بعد' : 'لا توجد قوالب تطابق البحث'}
                    hint={templates.length === 0 ? 'تُنشأ القوالب من وارد ثم تظهر هنا.' : undefined}
                  />
                ) : (
                  <table className="w-full table-fixed">
                    <thead>
                      <tr>
                        <th className="text-right">القالب</th>
                        <th className="w-24 text-right">الفئة</th>
                        <th className="w-36 text-right">الحالة</th>
                        <th className="w-24 text-right max-xl:hidden">المتغيرات</th>
                        <th className="w-32 text-right">العمليات</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {visible.map((t) => {
                        const s = STATUS[t.status] ?? { label: t.status, tone: 'slate' as StatusTone };
                        return (
                          <tr key={`${t.name}:${t.language}`} className="text-zinc-700 transition hover:bg-zinc-50/70">
                            <td data-card="title">
                              <button type="button" onClick={() => setOpen(t)} className="block w-full min-w-0 text-start">
                                <span className="block truncate font-medium text-zinc-950 hover:underline">
                                  <bdi dir="ltr">{t.name}</bdi>
                                  <span className="ms-1.5 text-xs font-normal text-zinc-400">{t.language}</span>
                                </span>
                                <span className="mt-0.5 block truncate text-xs text-zinc-400">{t.header || firstLine(t.body)}</span>
                              </button>
                            </td>
                            <td className="text-zinc-600">{CATEGORY[t.category] ?? t.category}</td>
                            <td>
                              <StatusPill tone={s.tone}>{s.label}</StatusPill>
                              {t.rejectedReason && <p className="mt-0.5 truncate text-xs text-zinc-400" dir="ltr">{t.rejectedReason}</p>}
                            </td>
                            <td className="tabular-nums text-zinc-600 max-xl:hidden">{t.vars.length || '—'}</td>
                            <td>
                              <button
                                type="button"
                                onClick={() => setOpen(t)}
                                className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-start text-xs font-medium text-zinc-700 transition hover:bg-zinc-50"
                              >
                                {t.status === 'APPROVED' ? (
                                  <>
                                    <Send className="size-3.5 rtl:-scale-x-100" strokeWidth={1.75} />
                                    إرسال تجربة
                                  </>
                                ) : (
                                  'عرض القالب'
                                )}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </TableShell>
            </>
          )}
        </>
      )}

      {tab === 'messages' && <MessagesLog version={testsVersion} />}
      {tab === 'codes' && <WaridCodes version={testsVersion} />}
      {tab === 'credit' && <WaridCredit version={testsVersion} />}

      {keyOpen && (
        <WaridKeyDrawer
          onClose={() => setKeyOpen(false)}
          onSaved={() => {
            setKeySaved(true);
            void load();
            setTestsVersion((v) => v + 1);
          }}
        />
      )}

      {open && (
        <TestDrawer
          template={open}
          onClose={() => setOpen(null)}
          onSent={() => setTestsVersion((v) => v + 1)}
        />
      )}
    </div>
  );
};

const KIND: Record<string, string> = {
  test: 'تجربة',
  shopper_code: 'رمز متسوق · وارد',
  login_code: 'رمز دخول · OTPIQ',
  team_invite: 'دعوة فريق',
  partner_invite: 'دعوة شريك',
};

const DELIVERY: Record<string, string> = {
  pending: 'قيد الإرسال',
  sent: 'خرجت ولم تصل بعد',
  delivered: 'وصلت',
  read: 'قُرئت',
  failed: 'فشل التسليم',
};

const CHANNEL: Record<string, string> = { whatsapp: 'واتساب', telegram: 'تيليجرام', sms: 'رسالة نصية' };

/** Why the Warid credit tile has no number, in the team's words. */
const WARID_CREDIT_ERRORS: Record<string, string> = {
  no_key: 'لم يُربط وارد بعد',
  key_refused: 'مفتاح وارد المحفوظ لا يسمح بقراءة الرصيد',
  unreachable: 'تعذر الاتصال بوارد',
  no_credit: 'وارد لم يرسل الرصيد',
};

/** Asks Warid or OTPIQ, on demand, whether a sign-in code reached the person. */
const DeliveryCheck = ({ id }: { id: string }) => {
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  const [text, setText] = useState('');
  if (state === 'done') return <p className="mt-0.5 truncate text-xs text-zinc-500">{text}</p>;
  return (
    <button
      type="button"
      disabled={state === 'busy'}
      onClick={async () => {
        setState('busy');
        try {
          const d = await whatsappService.delivery(id);
          const parts = [
            d.status ? DELIVERY[d.status] ?? d.status : 'لا تتوفر حالة التسليم',
            d.channel ? CHANNEL[d.channel] ?? d.channel : null,
            d.cost != null ? `${d.cost.toLocaleString('en-US')} د.ع` : null,
          ].filter(Boolean);
          setText(parts.join(' · '));
        } catch {
          setText('تعذر جلب حالة التسليم');
        }
        setState('done');
      }}
      className="mt-0.5 block text-start text-xs font-medium text-zinc-500 underline decoration-zinc-300 underline-offset-2 hover:text-zinc-900 disabled:opacity-60"
    >
      {state === 'busy' ? 'جارٍ السؤال…' : 'تتبع التسليم'}
    </button>
  );
};

/** Every message Mel sent from its number since the log began, newest first. */
const MessagesLog = ({ version }: { version: number }) => {
  const [rows, setRows] = useState<WhatsAppMessage[]>([]);
  const [total, setTotal] = useState(0);
  const [day, setDay] = useState({ sent: 0, failed: 0 });
  /** Which query `rows` belongs to; anything else is still loading. */
  const [loadedKey, setLoadedKey] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [kind, setKind] = useState('all');
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  const [error, setError] = useState('');
  const [balances, setBalances] = useState<WhatsAppBalances | null>(null);

  useEffect(() => {
    let live = true;
    whatsappService
      .balances()
      .then((b) => live && setBalances(b))
      .catch(() => live && setBalances({ warid: null, waridError: 'unreachable', otpiq: null }));
    return () => {
      live = false;
    };
  }, [version]);

  useEffect(() => {
    const timer = setTimeout(() => setTerm(search.trim()), 350);
    return () => clearTimeout(timer);
  }, [search]);

  const key = [page, pageSize, kind, status, term, version].join(':');

  useEffect(() => {
    let live = true;
    whatsappService
      .messages({ kind, status, search: term || undefined, take: pageSize, skip: (page - 1) * pageSize })
      .then((res) => {
        if (!live) return;
        setError('');
        setRows(res.items);
        setTotal(res.total);
        setDay(res.last24h);
        setLoadedKey(key);
      })
      .catch((err) => {
        if (!live) return;
        setError(errorMessage(err, 'تعذر تحميل السجل'));
        setRows([]);
        setLoadedKey(key);
      });
    return () => {
      live = false;
    };
  }, [page, pageSize, kind, status, term, version, key]);

  const loading = loadedKey !== key;
  const filtered = kind !== 'all' || status !== 'all' || !!term;

  return (
    <>
      {error && <AlertMessage>{error}</AlertMessage>}
      <StatStrip
        cols={4}
        items={[
          {
            label: 'رصيد وارد',
            value: balances?.warid ? `$${balances.warid.creditUsd.toFixed(2)}` : '—',
            tone: balances?.warid?.low ? 'red' : 'green',
            sub: !balances
              ? '…'
              : balances.warid
                ? balances.warid.low
                  ? 'منخفض، اشحنه من وارد'
                  : 'رموز المتسوقين والقوالب'
                : WARID_CREDIT_ERRORS[balances.waridError ?? ''] ?? 'تعذرت قراءته من وارد',
          },
          {
            label: 'رصيد OTPIQ',
            value: balances?.otpiq ? `${balances.otpiq.creditIqd.toLocaleString('en-US')} د.ع` : '—',
            tone: balances?.otpiq && balances.otpiq.creditIqd < OTPIQ_LOW_IQD ? 'red' : 'green',
            sub: !balances
              ? '…'
              : balances.otpiq
                ? balances.otpiq.creditIqd < OTPIQ_LOW_IQD
                  ? 'منخفض، اشحنه من OTPIQ'
                  : 'رموز دخول التجار والفريق'
                : 'تعذرت قراءته من OTPIQ',
          },
          { label: 'أُرسلت آخر 24 ساعة', value: day.sent, sub: 'كل الأنواع' },
          { label: 'لم تُرسل آخر 24 ساعة', value: day.failed, sub: 'السبب تحت كل رسالة' },
        ]}
      />

      <SearchFiltersBar
        search={search}
        onSearchChange={(value) => {
          setSearch(value);
          setPage(1);
        }}
        placeholder="ابحث برقم الهاتف أو القالب أو المرسل"
        filterCount={(kind === 'all' ? 0 : 1) + (status === 'all' ? 0 : 1)}
        filterPanel={
          <div className="space-y-3">
            <SelectField
              label="النوع"
              value={kind}
              options={[{ value: 'all', label: 'كل الأنواع' }, ...Object.entries(KIND).map(([value, label]) => ({ value, label }))]}
              onChange={(value) => {
                setKind(value);
                setPage(1);
              }}
            />
            <SelectField
              label="النتيجة"
              value={status}
              options={[
                { value: 'all', label: 'الكل' },
                { value: 'sent', label: 'أُرسلت' },
                { value: 'failed', label: 'لم تُرسل' },
              ]}
              onChange={(value) => {
                setStatus(value);
                setPage(1);
              }}
            />
            {(kind !== 'all' || status !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setKind('all');
                  setStatus('all');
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
            totalPages={Math.max(1, Math.ceil(total / pageSize))}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setPage(1);
            }}
          />
        }
      >
        {loading ? (
          <TableSkeleton bare />
        ) : rows.length === 0 ? (
          <EmptyState
            kind="ledger"
            icon={Send}
            title={filtered ? 'لا توجد رسائل تطابق البحث' : 'لم يُرسل رقم ميل أي رسالة بعد'}
            hint={filtered ? undefined : 'رموز الدخول والدعوات والتجارب تظهر هنا من لحظة تشغيل السجل.'}
          />
        ) : (
          <table className="w-full table-fixed">
            <thead>
              <tr>
                <th className="w-32 text-right">النوع</th>
                <th className="w-40 text-right">الوقت</th>
                <th className="text-right">القالب</th>
                <th className="w-36 text-right">الرقم</th>
                <th className="w-40 text-right">المرسل</th>
                <th className="w-52 text-right">النتيجة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {rows.map((row) => (
                <tr key={row.id} className="text-zinc-700">
                  <td data-card="title" className="text-zinc-950">{KIND[row.kind] ?? row.kind}</td>
                  <td className="whitespace-nowrap tabular-nums text-zinc-500">{dateTime(row.createdAt)}</td>
                  <td>
                    <span className="block truncate text-zinc-700">
                      {row.template ? <bdi dir="ltr">{row.template}</bdi> : <span className="text-zinc-400">رمز تحقق</span>}
                    </span>
                    {row.params.length > 0 && <span className="block truncate text-xs text-zinc-400">{row.params.join(' · ')}</span>}
                  </td>
                  <td className="whitespace-nowrap tabular-nums text-zinc-600"><span dir="ltr">{formatPhone(row.to)}</span></td>
                  <td>
                    {row.by ? (
                      <span className="flex min-w-0 items-center gap-2">
                        <UserAvatar seed={row.by.id} src={row.by.avatar} team className="size-6" />
                        <span className="truncate">{row.by.name || '—'}</span>
                      </span>
                    ) : (
                      <span className="flex min-w-0 items-center gap-2 text-zinc-500">
                        <IconMark icon={Bot} className="size-6 rounded-full" />
                        تلقائي
                      </span>
                    )}
                  </td>
                  <td>
                    {row.sent ? (
                      <>
                        <StatusPill tone="green">أُرسلت</StatusPill>
                        {row.trackable && <DeliveryCheck id={row.id} />}
                      </>
                    ) : (
                      <>
                        <StatusPill tone="red">لم تُرسل</StatusPill>
                        {row.reason && <p className="mt-0.5 truncate text-xs text-zinc-400">{REASON[row.reason] ?? row.reason}</p>}
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </TableShell>
    </>
  );
};

/** The template as WhatsApp will show it, on the chat wallpaper. */
const Preview = ({ template, values }: { template: WhatsAppTemplate; values: Record<string, Record<string, string>> }) => (
  <div className="chat-wallpaper rounded-2xl border border-zinc-200/80 p-4">
    <div className="ms-auto max-w-[340px] rounded-2xl rounded-ss-md bg-white p-3 text-[13px] leading-6 text-zinc-800 shadow-sm">
      {template.header && <p className="mb-1 font-semibold text-zinc-950">{renderText(template.header, values.header ?? {})}</p>}
      <p className="whitespace-pre-wrap break-words">{renderText(template.body, values.body ?? {})}</p>
      {template.footer && <p className="mt-1 text-xs text-zinc-400">{template.footer}</p>}
    </div>
    {template.buttons.length > 0 && (
      <div className="ms-auto mt-1 max-w-[340px] space-y-1">
        {template.buttons.map((b, index) => (
          <div key={index} className="flex items-center justify-center gap-1.5 rounded-xl bg-white py-2 text-[13px] font-medium text-sky-700 shadow-sm">
            {b.type === 'url' ? <ExternalLink className="size-3.5" strokeWidth={1.75} /> : <Reply className="size-3.5" strokeWidth={1.75} />}
            {b.text}
          </div>
        ))}
      </div>
    )}
  </div>
);

const TestDrawer = ({ template, onClose, onSent }: { template: WhatsAppTemplate; onClose: () => void; onSent: () => void }) => {
  const approved = template.status === 'APPROVED';
  const [phone, setPhone] = useState(() => localStorage.getItem(LAST_PHONE_KEY) ?? '');
  const [params, setParams] = useState<string[]>(() => template.vars.map((v) => v.example ?? ''));
  const [result, setResult] = useState<{ ok: boolean; text: ReactNode } | null>(null);

  /** Typed values by part and key, for the preview. */
  const values = useMemo(() => {
    const out: Record<string, Record<string, string>> = {};
    template.vars.forEach((v, i) => {
      out[v.part] = { ...(out[v.part] ?? {}), [v.key]: params[i] ?? '' };
    });
    return out;
  }, [template.vars, params]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setResult(null);
    if (!phone.trim()) {
      setResult({ ok: false, text: 'اكتب رقم الهاتف' });
      return;
    }
    if (params.some((v) => !v.trim())) {
      setResult({ ok: false, text: 'املأ كل المتغيرات قبل الإرسال' });
      return;
    }
    try {
      const res = await whatsappService.sendTest({ name: template.name, language: template.language, phone, params });
      localStorage.setItem(LAST_PHONE_KEY, phone);
      setResult(
        res.sent
          ? {
              ok: true,
              text: (
                <>
                  أُرسلت التجربة إلى <bdi dir="ltr">{formatPhone(res.to)}</bdi>. تظهر في صندوق الرسائل وفي سجل الرسائل.
                </>
              ),
            }
          : { ok: false, text: res.reason ? REASON[res.reason] : REASON.failed },
      );
      onSent();
    } catch (err) {
      setResult({ ok: false, text: errorMessage(err, REASON.failed) });
    }
  };

  const status = STATUS[template.status] ?? { label: template.status, tone: 'slate' as StatusTone };

  return (
    <DrawerForm onSubmit={(event) => submit(event)}>
      <SideDrawer
        title={approved ? 'إرسال تجربة' : 'عرض القالب'}
        subtitle={`${template.name} · ${CATEGORY[template.category] ?? template.category}`}
        icon={<MessageCircle />}
        maxWidth="max-w-3xl"
        onClose={onClose}
        footer={approved ? <TestFooter onCancel={onClose} /> : <CloseFooter onClose={onClose} />}
      >
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="space-y-5">
            {approved ? (
              <>
                <FormField label="رقم الهاتف" type="tel" value={phone} placeholder="07701234567" required onChange={setPhone} />
                {template.vars.map((v, i) => (
                  <FormField
                    key={`${v.part}-${v.key}`}
                    label={`{{${v.key}}} ${PART[v.part] ?? v.part}`}
                    value={params[i]}
                    placeholder={v.example ? `مثال: ${v.example}` : undefined}
                    required
                    onChange={(value) => setParams((current) => current.map((p, j) => (j === i ? value : p)))}
                  />
                ))}
                {template.vars.length === 0 && <p className="text-xs text-zinc-500">هذا القالب بلا متغيرات، يكفي رقم الهاتف.</p>}
                <p className="text-xs text-zinc-400">تُرسل من رقم ميل وتُحسب كرسالة عادية في رصيد وارد وميتا.</p>
              </>
            ) : (
              <p className="text-sm text-zinc-500">
                لا تُرسل التجارب إلا من قالب معتمد. القوالب تُعدَّل من وارد ثم تراجعها ميتا، وتتحدث حالتها هنا.
              </p>
            )}
            {result &&
              (result.ok ? (
                <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{result.text}</p>
              ) : (
                <AlertMessage>{result.text}</AlertMessage>
              ))}
          </div>
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-ink">المعاينة</h3>
              <StatusPill tone={status.tone}>{status.label}</StatusPill>
            </div>
            <Preview template={template} values={values} />
            {template.rejectedReason && (
              <p className="text-xs text-zinc-500">
                سبب ميتا: <span dir="ltr">{template.rejectedReason}</span>
              </p>
            )}
          </div>

        </div>
      </SideDrawer>
    </DrawerForm>
  );
};

const TestFooter = ({ onCancel }: { onCancel: () => void }) => (
  <DrawerFooter onCancel={onCancel} submitLabel="إرسال التجربة" cancelLabel="إغلاق" />
);

/** For a template that can't be sent: only a close button. */
const CloseFooter = ({ onClose }: { onClose: () => void }) => {
  const close = useModalClose();
  return (
    <div className="flex justify-end">
      <button
        type="button"
        onClick={() => (close ? close(onClose) : onClose())}
        className="h-10 rounded-xl border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
      >
        إغلاق
      </button>
    </div>
  );
};

export default WhatsApp;
