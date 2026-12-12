import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeftRight, Check, Copy, UserMinus, Users } from 'lucide-react';
import {
  ActionButtons,
  AlertMessage,
  ConfirmDeleteModal,
  DrawerFooter,
  DrawerForm,
  EmptyState,
  FormField,
  LoadingState,
  MenuItem,
  PageHeader,
  Pagination,
  PrimaryActionButton,
  RowMenu,
  SelectField,
  SideDrawer,
  StatusPill,
  StatusSwitch,
  TableShell,
} from '@/components/dashboard';
import { cn } from '@/lib/utils';
import {
  salesLink,
  salesTeamService,
  type SalesAccount,
  type SalesMember,
  type SalesStats,
} from '../services/salesTeamService';

/**
 * فريق المبيعات: each sales member's invite link and what came of it.
 *
 * A member's link is `mel.iq/?ref=<code>`. Accounts that sign up through it
 * are credited to them; the table shows, for the chosen period, how many
 * opened the link, made an account, built and published a store, are on a
 * plan now, and paid. Below it, the accounts themselves, one member or all.
 */

const RANGES = [
  { days: 0, label: 'الكل' },
  { days: 7, label: '7 أيام' },
  { days: 30, label: '30 يوم' },
  { days: 90, label: '90 يوم' },
] as const;

/** Baghdad calendar day `offset` days from today, `YYYY-MM-DD`. */
const baghdadDay = (offset = 0) =>
  new Date(Date.now() + 3 * 3600_000 + offset * 86400_000).toISOString().slice(0, 10);

const fmt = (n: number) => n.toLocaleString('en-US');
const money = (n: number) => `${Math.round(n).toLocaleString('en-US')} د.ع`;
const dateLabel = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('en-GB', { timeZone: 'Asia/Baghdad' }) : '—';

/** `+9647701234567` → `0770 123 4567`. */
const formatPhone = (phone: string | null) => {
  if (!phone) return '—';
  const local = phone.replace(/^\+?964/, '0');
  return local.length === 11 ? `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}` : phone;
};

const errorMessage = (err: unknown, fallback: string) => {
  const message = (err as { response?: { data?: { message?: string | string[] } } })?.response?.data?.message;
  if (Array.isArray(message)) return message[0] ?? fallback;
  return message || fallback;
};

const STATUS: Record<string, { label: string; tone: 'green' | 'red' | 'slate' | 'amber' }> = {
  ACTIVE: { label: 'فعال', tone: 'green' },
  EXPIRED: { label: 'منتهي', tone: 'red' },
  INACTIVE: { label: 'غير فعال', tone: 'slate' },
  CANCELLED: { label: 'ملغي', tone: 'amber' },
};

/** The numbers each member row shows, in order. */
const COLUMNS: Array<{ key: keyof SalesStats; label: string }> = [
  { key: 'visitors', label: 'فتحوا الرابط' },
  { key: 'accounts', label: 'حسابات' },
  { key: 'withStore', label: 'أنشأوا متجراً' },
  { key: 'published', label: 'نشروا' },
  { key: 'onPlan', label: 'باقة فعالة' },
  { key: 'paid', label: 'دفعوا' },
];

type FormState = { name: string; phone: string; code: string; note: string };
const emptyForm: FormState = { name: '', phone: '', code: '', note: '' };

const SalesTeam = () => {
  const [days, setDays] = useState<number>(0);
  const range = useMemo(
    () => (days ? { from: baghdadDay(-(days - 1)), to: baghdadDay() } : {}),
    [days],
  );

  const [members, setMembers] = useState<SalesMember[]>([]);
  const [totals, setTotals] = useState<SalesStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [memberFilter, setMemberFilter] = useState('');
  const [accounts, setAccounts] = useState<SalesAccount[]>([]);
  const [accountsTotal, setAccountsTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [accountsLoading, setAccountsLoading] = useState(true);

  const [editing, setEditing] = useState<SalesMember | null>(null);
  const [showDrawer, setShowDrawer] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [formError, setFormError] = useState('');
  const [toRemove, setToRemove] = useState<SalesMember | null>(null);
  const [copied, setCopied] = useState('');
  const [moving, setMoving] = useState<SalesAccount | null>(null);
  const [moveTo, setMoveTo] = useState('');
  const [toUnassign, setToUnassign] = useState<SalesAccount | null>(null);

  const loadMembers = useCallback(async () => {
    setError('');
    try {
      const result = await salesTeamService.members(range);
      setMembers(result.data ?? []);
      setTotals(result.totals ?? null);
    } catch (err) {
      setError(errorMessage(err, 'تعذر تحميل فريق المبيعات'));
    } finally {
      setLoading(false);
    }
  }, [range]);

  const loadAccounts = useCallback(async () => {
    setAccountsLoading(true);
    try {
      const result = await salesTeamService.accounts({
        ...range,
        memberId: memberFilter || undefined,
        page,
        pageSize,
      });
      setAccounts(result.data ?? []);
      setAccountsTotal(result.total ?? 0);
    } catch (err) {
      setError(errorMessage(err, 'تعذر تحميل الحسابات'));
    } finally {
      setAccountsLoading(false);
    }
  }, [range, memberFilter, page, pageSize]);

  useEffect(() => {
    void loadMembers();
  }, [loadMembers]);

  useEffect(() => {
    void loadAccounts();
  }, [loadAccounts]);

  const reload = async () => {
    await Promise.all([loadMembers(), loadAccounts()]);
  };

  const copyLink = async (code: string) => {
    try {
      await navigator.clipboard.writeText(salesLink(code));
      setCopied(code);
      window.setTimeout(() => setCopied((current) => (current === code ? '' : current)), 1500);
    } catch {
      setError('تعذر نسخ الرابط');
    }
  };

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setFormError('');
    setShowDrawer(true);
  };

  const openEdit = (member: SalesMember) => {
    setEditing(member);
    setForm({ name: member.name, phone: member.phone ?? '', code: member.code, note: member.note ?? '' });
    setFormError('');
    setShowDrawer(true);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!form.name.trim()) {
      setFormError('الاسم مطلوب');
      return;
    }
    const code = form.code.trim().toLowerCase();
    if (code && !/^[a-z0-9](?:[a-z0-9-]{1,30}[a-z0-9])$/.test(code)) {
      setFormError('رمز الرابط: 3 إلى 32 حرفاً إنجليزياً صغيراً أو أرقاماً أو شرطة (-)');
      return;
    }
    setFormError('');
    try {
      const input = { name: form.name.trim(), phone: form.phone.trim(), note: form.note.trim() };
      if (editing) {
        await salesTeamService.update(editing.id, { ...input, ...(code && code !== editing.code ? { code } : {}) });
      } else {
        await salesTeamService.create({
          name: input.name,
          ...(input.phone ? { phone: input.phone } : {}),
          ...(input.note ? { note: input.note } : {}),
          ...(code ? { code } : {}),
        });
      }
      setShowDrawer(false);
      await reload();
    } catch (err) {
      setFormError(errorMessage(err, 'تعذر حفظ العضو'));
    }
  };

  const toggleActive = async (member: SalesMember) => {
    setMembers((rows) => rows.map((m) => (m.id === member.id ? { ...m, active: !m.active } : m)));
    try {
      await salesTeamService.update(member.id, { active: !member.active });
    } catch (err) {
      setMembers((rows) => rows.map((m) => (m.id === member.id ? { ...m, active: member.active } : m)));
      setError(errorMessage(err, 'تعذر تغيير الحالة'));
    }
  };

  const handleRemove = async () => {
    if (!toRemove) return;
    try {
      await salesTeamService.remove(toRemove.id);
      setToRemove(null);
      if (memberFilter === toRemove.id) setMemberFilter('');
      await reload();
    } catch (err) {
      setToRemove(null);
      setError(errorMessage(err, 'تعذر حذف العضو'));
    }
  };

  const handleMove = async (event: FormEvent) => {
    event.preventDefault();
    if (!moving || !moveTo) return;
    try {
      await salesTeamService.assign(moving.id, moveTo);
      setMoving(null);
      await reload();
    } catch (err) {
      setError(errorMessage(err, 'تعذر نقل الحساب'));
      setMoving(null);
    }
  };

  const handleUnassign = async () => {
    if (!toUnassign) return;
    try {
      await salesTeamService.assign(toUnassign.id, null);
      setToUnassign(null);
      await reload();
    } catch (err) {
      setToUnassign(null);
      setError(errorMessage(err, 'تعذر إزالة الحساب'));
    }
  };

  if (loading) return <LoadingState />;

  const filterOptions = [
    { value: '', label: 'كل الأعضاء' },
    ...members.map((m) => ({ value: m.id, label: m.name })),
  ];

  return (
    <div className="page-shell space-y-6 bg-[#f8fafc] text-right" dir="rtl">
      <PageHeader
        title="فريق المبيعات"
        description="لكل عضو رابط دعوة خاص. كل حساب يُنشأ من الرابط يُحسب للعضو، ومعه المتجر والباقة والدفع."
        icon={<Users className="h-5 w-5" />}
        action={<PrimaryActionButton onClick={openCreate}>إضافة عضو</PrimaryActionButton>}
      />

      {error && <AlertMessage>{error}</AlertMessage>}

      <div className="flex w-full gap-1 rounded-2xl border border-slate-200 bg-white p-1 sm:w-fit" role="tablist" aria-label="الفترة">
        {RANGES.map((option) => (
          <button
            key={option.days}
            type="button"
            role="tab"
            aria-selected={days === option.days}
            onClick={() => {
              setDays(option.days);
              setPage(1);
            }}
            className={cn(
              'h-9 flex-1 rounded-xl px-4 text-sm font-black whitespace-nowrap transition sm:flex-none',
              days === option.days ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800',
            )}
          >
            {option.label}
          </button>
        ))}
      </div>

      <TableShell>
        {members.length === 0 ? (
          <EmptyState
            title="لا يوجد أعضاء في فريق المبيعات"
            action={<PrimaryActionButton onClick={openCreate}>إضافة عضو</PrimaryActionButton>}
          />
        ) : (
          <table className="w-full min-w-[1080px]">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60 text-xs text-slate-600">
                <th className="px-4 py-4 text-right">العضو</th>
                <th className="px-4 py-4 text-right">رابط الدعوة</th>
                {COLUMNS.map((c) => (
                  <th key={c.key} className="px-3 py-4 text-right">{c.label}</th>
                ))}
                <th className="px-3 py-4 text-right">المدفوع</th>
                <th className="px-3 py-4 text-right">مفعل</th>
                <th className="px-4 py-4 text-right">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {members.map((member) => (
                <tr
                  key={member.id}
                  className={cn(
                    'text-sm text-slate-700 transition hover:bg-slate-50/70',
                    memberFilter === member.id && 'bg-slate-50',
                    !member.active && 'text-slate-400',
                  )}
                >
                  <td className="px-4 py-3" data-card="title">
                    <button
                      type="button"
                      className="text-right"
                      onClick={() => {
                        setMemberFilter(member.id);
                        setPage(1);
                      }}
                      title="عرض حساباته"
                    >
                      <span className="block font-black text-slate-950 hover:underline">{member.name}</span>
                      {member.phone && (
                        <span className="block text-xs text-slate-500" dir="ltr">{formatPhone(member.phone)}</span>
                      )}
                    </button>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => copyLink(member.code)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold text-slate-600 hover:border-slate-300"
                      aria-label={`نسخ رابط ${member.name}`}
                    >
                      {copied === member.code ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span dir="ltr">mel.iq/?ref={member.code}</span>
                    </button>
                  </td>
                  {COLUMNS.map((c) => (
                    <td key={c.key} className="px-3 py-3 font-bold tabular-nums">{fmt(member.stats[c.key])}</td>
                  ))}
                  <td className={cn('px-3 py-3 font-bold tabular-nums', member.stats.revenue > 0 && 'text-emerald-600')}>
                    {money(member.stats.revenue)}
                  </td>
                  <td className="px-3 py-3">
                    <StatusSwitch
                      active={member.active}
                      label={`تفعيل رابط ${member.name}`}
                      onClick={() => void toggleActive(member)}
                    />
                  </td>
                  <td className="px-4 py-3">
                    <ActionButtons subject={member.name} onEdit={() => openEdit(member)} onDelete={() => setToRemove(member)} />
                  </td>
                </tr>
              ))}
              {totals && members.length > 1 && (
                <tr className="bg-slate-50/80 text-sm font-black text-slate-900" data-card="hide">
                  <td className="px-4 py-3">المجموع</td>
                  <td className="px-4 py-3" />
                  {COLUMNS.map((c) => (
                    <td key={c.key} className="px-3 py-3 tabular-nums">{fmt(totals[c.key])}</td>
                  ))}
                  <td className={cn('px-3 py-3 tabular-nums', totals.revenue > 0 && 'text-emerald-600')}>{money(totals.revenue)}</td>
                  <td className="px-3 py-3" />
                  <td className="px-4 py-3" />
                </tr>
              )}
            </tbody>
          </table>
        )}
      </TableShell>

      {members.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-lg font-black text-slate-950">الحسابات</h2>
              <p className="text-xs text-slate-500">{fmt(accountsTotal)} حساب في الفترة المختارة</p>
            </div>
            <div className="sm:w-64">
              <SelectField
                label="العضو"
                value={memberFilter}
                options={filterOptions}
                onChange={(value) => {
                  setMemberFilter(value);
                  setPage(1);
                }}
              />
            </div>
          </div>

          <TableShell
            footer={
              accountsTotal > pageSize ? (
                <Pagination
                  page={page}
                  totalPages={Math.max(1, Math.ceil(accountsTotal / pageSize))}
                  pageSize={pageSize}
                  onPageChange={setPage}
                  onPageSizeChange={(size) => {
                    setPageSize(size);
                    setPage(1);
                  }}
                />
              ) : undefined
            }
          >
            {accountsLoading && accounts.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-400">جاري التحميل…</div>
            ) : accounts.length === 0 ? (
              <EmptyState title="لا توجد حسابات بعد" />
            ) : (
              <table className={cn('w-full min-w-[980px]', accountsLoading && 'opacity-60')}>
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/60 text-xs text-slate-600">
                    <th className="px-4 py-4 text-right">الحساب</th>
                    <th className="px-4 py-4 text-right">العضو</th>
                    <th className="px-4 py-4 text-right">التسجيل</th>
                    <th className="px-4 py-4 text-right">المتجر</th>
                    <th className="px-4 py-4 text-right">الباقة</th>
                    <th className="px-4 py-4 text-right">منشور</th>
                    <th className="px-4 py-4 text-right">المدفوع</th>
                    <th className="px-4 py-4 text-right">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {accounts.map((account) => {
                    const store = account.stores[0];
                    const status = store?.subscriptionStatus ? STATUS[store.subscriptionStatus] : null;
                    return (
                      <tr key={account.id} className="text-sm text-slate-700 transition hover:bg-slate-50/70">
                        <td className="px-4 py-3" data-card="title">
                          <span className="block font-black text-slate-950">{account.name || 'بدون اسم'}</span>
                          <span className="block text-xs text-slate-500" dir="ltr">{formatPhone(account.phone)}</span>
                        </td>
                        <td className="px-4 py-3">{account.member?.name ?? '—'}</td>
                        <td className="px-4 py-3 tabular-nums">{dateLabel(account.attributedAt)}</td>
                        <td className="px-4 py-3">
                          {store ? (
                            <Link to={`/dashboard/stores/${store.id}`} className="font-bold text-slate-900 hover:underline">
                              {store.name || store.subdomain || 'متجر'}
                              {account.stores.length > 1 && (
                                <span className="ms-1 text-xs font-normal text-slate-500">+{account.stores.length - 1}</span>
                              )}
                            </Link>
                          ) : (
                            <span className="text-slate-400">لم ينشئ متجراً</span>
                          )}
                          {store?.subdomain && (
                            <span className="block text-xs text-slate-500" dir="ltr">{store.subdomain}.mel.iq</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {store?.plan ? (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-bold">{store.plan}</span>
                              {status && <StatusPill tone={status.tone}>{status.label}</StatusPill>}
                            </div>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {store ? (store.published ? 'نعم' : 'لا') : '—'}
                        </td>
                        <td className={cn('px-4 py-3 font-bold tabular-nums', account.paid > 0 && 'text-emerald-600')}>
                          {account.paid > 0 ? money(account.paid) : '—'}
                        </td>
                        <td className="px-4 py-3">
                          <RowMenu label={`خيارات ${account.name || 'الحساب'}`}>
                            {(close) => (
                              <>
                                <MenuItem
                                  icon={<ArrowLeftRight className="h-4 w-4" />}
                                  label="نقل لعضو آخر"
                                  onClick={() => {
                                    setMoving(account);
                                    setMoveTo(members.find((m) => m.id !== account.member?.id)?.id ?? '');
                                    close();
                                  }}
                                />
                                <MenuItem
                                  icon={<UserMinus className="h-4 w-4" />}
                                  label="إزالة من فريق المبيعات"
                                  tone="danger"
                                  onClick={() => {
                                    setToUnassign(account);
                                    close();
                                  }}
                                />
                              </>
                            )}
                          </RowMenu>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </TableShell>
        </div>
      )}

      {showDrawer && (
        <DrawerForm onSubmit={handleSubmit}>
          <SideDrawer
            title={editing ? 'تعديل العضو' : 'إضافة عضو'}
            subtitle={editing?.name}
            icon={<Users className="h-6 w-6" />}
            maxWidth="max-w-xl"
            onClose={() => setShowDrawer(false)}
            footer={<DrawerFooter onCancel={() => setShowDrawer(false)} submitLabel={editing ? 'حفظ' : 'إضافة'} />}
          >
            <div className="grid grid-cols-1 gap-5">
              <FormField
                label="الاسم"
                value={form.name}
                required
                onChange={(value) => setForm((current) => ({ ...current, name: value }))}
              />
              <FormField
                label="الهاتف"
                value={form.phone}
                type="tel"
                placeholder="07701234567"
                onChange={(value) => setForm((current) => ({ ...current, phone: value }))}
              />
              <div>
                <FormField
                  label="رمز الرابط"
                  value={form.code}
                  placeholder={editing ? undefined : 'يُختار تلقائياً'}
                  onChange={(value) => setForm((current) => ({ ...current, code: value }))}
                />
                <p className="mt-2 text-xs text-slate-500" dir="ltr">
                  {salesLink(form.code.trim().toLowerCase() || '…')}
                </p>
                {editing && form.code.trim().toLowerCase() !== editing.code && (
                  <p className="mt-1 text-xs font-bold text-amber-600">الرابط القديم سيتوقف عن العمل.</p>
                )}
              </div>
              <FormField
                label="ملاحظة"
                value={form.note}
                onChange={(value) => setForm((current) => ({ ...current, note: value }))}
              />
              {formError && <AlertMessage>{formError}</AlertMessage>}
            </div>
          </SideDrawer>
        </DrawerForm>
      )}

      {moving && (
        <DrawerForm onSubmit={handleMove}>
          <SideDrawer
            title="نقل الحساب"
            subtitle={moving.name || formatPhone(moving.phone)}
            icon={<ArrowLeftRight className="h-6 w-6" />}
            maxWidth="max-w-md"
            onClose={() => setMoving(null)}
            footer={<DrawerFooter onCancel={() => setMoving(null)} submitLabel="نقل" />}
          >
            <SelectField
              label="إلى العضو"
              value={moveTo}
              required
              options={members.filter((m) => m.id !== moving.member?.id).map((m) => ({ value: m.id, label: m.name }))}
              onChange={setMoveTo}
            />
          </SideDrawer>
        </DrawerForm>
      )}

      {toRemove && (
        <ConfirmDeleteModal
          title="حذف العضو"
          description={
            toRemove.stats.accounts > 0
              ? `لدى ${toRemove.name} حسابات محسوبة له، لذا لا يمكن حذفه. أوقف رابطه بدلاً من ذلك.`
              : `سيتوقف رابط ${toRemove.name} عن العمل.`
          }
          onClose={() => setToRemove(null)}
          onConfirm={handleRemove}
        />
      )}

      {toUnassign && (
        <ConfirmDeleteModal
          title="إزالة الحساب من فريق المبيعات"
          confirmLabel="إزالة"
          description={`لن يُحسب حساب ${toUnassign.name || formatPhone(toUnassign.phone)} لأي عضو.`}
          onClose={() => setToUnassign(null)}
          onConfirm={handleUnassign}
        />
      )}
    </div>
  );
};

export default SalesTeam;
