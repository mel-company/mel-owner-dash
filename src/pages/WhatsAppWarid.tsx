import { useEffect, useState, type FormEvent } from 'react';
import { KeyRound, Wallet } from 'lucide-react';
import {
  AlertMessage,
  DrawerFooter,
  DrawerForm,
  EmptyState,
  FormField,
  Figure,
  SearchFiltersBar,
  SecondaryActionButton,
  SelectField,
  SideDrawer,
  StatusPill,
  TableShell,
  TableSkeleton,
  type StatusTone,
} from '@/components/dashboard';
import { whatsappService, type WaridCreditEntry, type WaridKeyState, type WaridOtpCode } from '../services/whatsappService';

/**
 * «رسائل واتساب» tabs that read Warid itself, not Mel's own log: every
 * sign-in code Warid sent with Mel's key, and every change to Warid credit.
 * Both go back to before Mel's log began. Warid pages with a cursor, so the
 * tables grow with «عرض المزيد» instead of numbered pages.
 */

const errorMessage = (err: unknown, fallback: string) => {
  const message = (err as { response?: { data?: { message?: string | string[] } } })?.response?.data?.message;
  if (Array.isArray(message)) return message[0] ?? fallback;
  return message || fallback;
};

const dateTime = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString('ar-IQ-u-nu-latn', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Baghdad' })
    : '—';

const formatPhone = (phone?: string | null) => {
  if (!phone) return '—';
  if (!phone.startsWith('+964')) return phone;
  const local = phone.replace(/^\+964/, '0');
  return local.length === 11 ? `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}` : phone;
};

/** One cursor-paged Warid list: first page on every key change, then more. */
function useCursorList<T>(key: string, fetchPage: (before?: string) => Promise<{ items: T[]; nextCursor: string | number | null }>) {
  const [rows, setRows] = useState<T[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [loadedKey, setLoadedKey] = useState('');
  const [more, setMore] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    fetchPage()
      .then((res) => {
        if (!live) return;
        setError('');
        setRows(res.items);
        setNext(res.nextCursor == null ? null : String(res.nextCursor));
        setLoadedKey(key);
      })
      .catch((err) => {
        if (!live) return;
        setError(errorMessage(err, 'تعذر القراءة من وارد'));
        setRows([]);
        setNext(null);
        setLoadedKey(key);
      });
    return () => {
      live = false;
    };
    // fetchPage changes with the key; the key is the dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const loadMore = () => {
    if (!next) return;
    setMore(true);
    fetchPage(next)
      .then((res) => {
        setRows((current) => [...current, ...res.items]);
        setNext(res.nextCursor == null ? null : String(res.nextCursor));
      })
      .catch((err) => setError(errorMessage(err, 'تعذر القراءة من وارد')))
      .finally(() => setMore(false));
  };

  return { rows, next, loading: loadedKey !== key, more, error, loadMore };
}

const MoreFooter = ({ show, busy, onClick }: { show: boolean; busy: boolean; onClick: () => void }) =>
  show ? (
    <div className="flex justify-center border-t border-zinc-100 p-3 max-xl:border-0">
      <SecondaryActionButton onClick={onClick}>{busy ? 'جاري الجلب…' : 'عرض المزيد'}</SecondaryActionButton>
    </div>
  ) : null;

const OTP_STATE: Record<string, { label: string; tone: StatusTone }> = {
  verified: { label: 'استُخدم', tone: 'green' },
  pending: { label: 'بانتظار الإدخال', tone: 'amber' },
  expired: { label: 'انتهى بلا استخدام', tone: 'slate' },
  failed: { label: 'لم يصل', tone: 'red' },
};

const DELIVERY: Record<string, string> = {
  sent: 'أُرسل',
  delivered: 'وصل',
  read: 'قُرئ',
  failed: 'فشل',
  pending: 'قيد الإرسال',
  queued: 'قيد الإرسال',
};

const OTP_FILTERS = [
  { value: 'all', label: 'كل الرموز' },
  { value: 'verified', label: 'المستخدمة' },
  { value: 'unused', label: 'غير المستخدمة' },
  { value: 'failed', label: 'التي لم تصل' },
  { value: 'sms', label: 'المرسلة SMS' },
];

/** Sign-in codes Warid sent for Mel (shoppers), straight from Warid. */
export const WaridCodes = ({ version }: { version: number }) => {
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [to, setTo] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setTo(search.replace(/[^\d+]/g, '')), 400);
    return () => clearTimeout(timer);
  }, [search]);

  const query = to.replace(/\D/g, '').length >= 10 ? to : '';
  const key = [filter, query, version].join(':');
  const list = useCursorList<WaridOtpCode>(key, (before) =>
    whatsappService.waridOtp({ filter, to: query || undefined, before }),
  );
  const filtered = filter !== 'all' || !!query;

  return (
    <>
      {list.error && <AlertMessage>{list.error}</AlertMessage>}
      <SearchFiltersBar
        search={search}
        onSearchChange={setSearch}
        placeholder="ابحث برقم الهاتف كاملاً"
        filterCount={filter === 'all' ? 0 : 1}
        filterPanel={<SelectField label="الرموز" value={filter} options={OTP_FILTERS} onChange={setFilter} />}
      />
      <TableShell footer={<MoreFooter show={!list.loading && !!list.next} busy={list.more} onClick={list.loadMore} />}>
        {list.loading ? (
          <TableSkeleton bare />
        ) : list.rows.length === 0 ? (
          <EmptyState
            kind="list"
            icon={KeyRound}
            title={filtered ? 'لا توجد رموز تطابق البحث' : 'لم يرسل وارد أي رمز تحقق بعد'}
            hint={filtered ? undefined : 'رموز دخول المتسوقين المرسلة عبر وارد تظهر هنا كما سجلها وارد، بدون الرمز نفسه.'}
          />
        ) : (
          <table className="w-full table-fixed">
            <thead>
              <tr>
                <th className="w-40 text-right">الرقم</th>
                <th className="w-40 text-right">الوقت</th>
                <th className="text-right">الطريقة</th>
                <th className="w-40 text-right">التسليم</th>
                <th className="w-24 text-right">المحاولات</th>
                <th className="w-40 text-right">الحالة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {list.rows.map((row) => {
                const state = OTP_STATE[row.state ?? ''];
                const delivery = row.via === 'sms' ? row.smsStatus : row.whatsappStatus;
                return (
                  <tr key={row.id} className="text-zinc-700">
                    <td data-card="title" className="whitespace-nowrap tabular-nums text-zinc-950">
                      <span dir="ltr">{formatPhone(row.to)}</span>
                    </td>
                    <td className="whitespace-nowrap tabular-nums text-zinc-500">{dateTime(row.createdAt)}</td>
                    <td className="truncate">
                      {row.via === 'sms' ? 'SMS' : 'واتساب'}
                      <span className="text-zinc-400"> · {row.from === 'own' ? 'رقم ميل' : 'رقم وارد'}</span>
                    </td>
                    <td>
                      <span className="block truncate">{delivery ? DELIVERY[delivery] ?? delivery : '—'}</span>
                      {row.whatsappError && <span className="block truncate text-xs text-zinc-400">{row.whatsappError}</span>}
                    </td>
                    <td className="tabular-nums text-zinc-500">{row.attempts ?? '—'}</td>
                    <td>
                      {state ? <StatusPill tone={state.tone}>{state.label}</StatusPill> : <span className="text-zinc-400">{row.state ?? '—'}</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </TableShell>
    </>
  );
};

const CREDIT_KIND: Record<string, string> = {
  welcome: 'رصيد الترحيب',
  topup: 'شحن',
  top_up: 'شحن',
  gift: 'هدية',
  otp: 'رموز تحقق',
  sms: 'رسائل SMS احتياطية',
  conversation: 'محادثات وحملات',
  message: 'رسائل عبر الـAPI',
  ai: 'الذكاء الاصطناعي',
  refund: 'استرجاع',
  adjustment: 'تعديل',
};

const usd = (n: number) => `${n < 0 ? '-' : ''}$${Math.abs(n).toFixed(n !== 0 && Math.abs(n) < 0.1 ? 4 : 2)}`;

/** Every top-up and charge on Warid credit, straight from Warid. */
export const WaridCredit = ({ version }: { version: number }) => {
  const list = useCursorList<WaridCreditEntry>(String(version), (before) => whatsappService.waridCreditHistory({ before }));

  return (
    <>
      {list.error && <AlertMessage>{list.error}</AlertMessage>}
      <TableShell footer={<MoreFooter show={!list.loading && !!list.next} busy={list.more} onClick={list.loadMore} />}>
        {list.loading ? (
          <TableSkeleton bare />
        ) : list.rows.length === 0 ? (
          <EmptyState kind="ledger" icon={Wallet} title="لا توجد حركة على رصيد وارد بعد" />
        ) : (
          <table className="w-full table-fixed">
            <thead>
              <tr>
                <th className="text-right">الحركة</th>
                <th className="w-44 text-right">الوقت</th>
                <th className="w-40 text-right">المبلغ</th>
                <th className="w-40 text-right">الرصيد بعدها</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {list.rows.map((row) => (
                <tr key={row.id} className="text-zinc-700">
                  <td data-card="title" className="text-zinc-950">
                    <span className="block truncate">{CREDIT_KIND[row.kind ?? ''] ?? row.kind ?? '—'}</span>
                    {(row.count != null && row.count > 1) || row.note ? (
                      <span className="block truncate text-xs text-zinc-400">
                        {[row.count != null && row.count > 1 ? `${row.count.toLocaleString('en-US')} رسالة` : null, row.note]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    ) : null}
                  </td>
                  <td className="whitespace-nowrap tabular-nums text-zinc-500">{dateTime(row.createdAt)}</td>
                  <td>
                    <Figure value={usd(row.amountUsd)} tone={row.amountUsd >= 0 ? 'green' : 'red'} />
                  </td>
                  <td className="tabular-nums text-zinc-600">
                    {row.balanceAfterUsd == null ? '—' : <Figure value={usd(row.balanceAfterUsd)} tone="none" />}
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

/**
 * Warid's workspace key and channel, saved once for every Mel send (templates,
 * tests, invites, credit, shopper codes). Owners and admins only; the key is
 * checked on Warid before it is saved and never shown again, only its end.
 */
export const WaridKeyDrawer = ({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) => {
  const [state, setState] = useState<WaridKeyState | null>(null);
  const [apiKey, setApiKey] = useState('');
  const [channelId, setChannelId] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  useEffect(() => {
    whatsappService
      .waridKey()
      .then((s) => {
        setState(s);
        setChannelId(s.channelId ?? '');
      })
      .catch(() => setState({ saved: false, keyEnd: null, channelId: null }));
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    try {
      const next = await whatsappService.saveWaridKey({ apiKey: apiKey.trim(), channelId: channelId.trim() || undefined });
      setState(next);
      setChannelId(next.channelId ?? '');
      setApiKey('');
      setDone(true);
      onSaved();
    } catch (err) {
      setError(errorMessage(err, 'تعذر حفظ المفتاح'));
    }
  };

  return (
    <DrawerForm onSubmit={(event) => submit(event)}>
      <SideDrawer
        title="مفتاح وارد"
        subtitle="تُرسل به القوالب والتجارب والدعوات ورموز المتسوقين"
        icon={<KeyRound />}
        maxWidth="max-w-lg"
        onClose={onClose}
        footer={<DrawerFooter onCancel={onClose} submitLabel="تحقق واحفظ" />}
      >
        <div className="space-y-5">
          {state === null ? (
            <TableSkeleton rows={2} />
          ) : (
            <p className="flex items-center gap-2 text-sm text-zinc-600">
              <StatusPill tone={state.saved ? 'green' : 'amber'} dot>
                {state.saved ? 'محفوظ' : 'غير محفوظ'}
              </StatusPill>
              {state.saved && state.keyEnd && (
                <span className="text-zinc-400">
                  ينتهي بـ <bdi dir="ltr">…{state.keyEnd}</bdi>
                </span>
              )}
            </p>
          )}
          <FormField
            label={state?.saved ? 'مفتاح جديد' : 'المفتاح'}
            value={apiKey}
            placeholder="يبدأ بـ mik_"
            required
            onChange={setApiKey}
          />
          <FormField label="معرّف القناة (اختياري)" value={channelId} placeholder="يُختار تلقائياً" onChange={setChannelId} />
          <p className="text-xs text-zinc-400">
            من وارد: المطورون ← مفاتيح API. أي مفتاح قراءة أو كتابة يكفي. إذا كانت في مساحة العمل قناة واتساب واحدة تُختار
            تلقائياً. الحفظ لا يشغّل رموز وارد للمتسوقين ولا يوقفها.
          </p>
          {done && (
            <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
              قبل وارد المفتاح وحُفظ.
            </p>
          )}
          {error && <AlertMessage>{error}</AlertMessage>}
        </div>
      </SideDrawer>
    </DrawerForm>
  );
};
