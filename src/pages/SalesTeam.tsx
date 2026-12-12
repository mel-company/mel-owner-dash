import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Check, Copy, Pencil, Trash2, Users } from 'lucide-react';
import {
  AlertMessage,
  ConfirmDeleteModal,
  DrawerFooter,
  DrawerForm,
  EmptyState,
  FormField,
  LoadingState,
  MenuItem,
  PageHeader,
  PrimaryActionButton,
  RowMenu,
  SideDrawer,
  StatusSwitch,
  SwitchField,
  TableShell,
} from '@/components/dashboard';
import { UserAvatar } from '@/components/UserAvatar';
import { SalesPayTab } from '@/components/sales/SalesPayTab';
import { cn } from '@/lib/utils';
import {
  salesLink,
  salesTeamService,
  type SalesAccount,
  type SalesMember,
  type SalesStats,
} from '../services/salesTeamService';

/**
 * فريق المبيعات: each member's invite link and what it brought in.
 *
 * One short table: link, accounts, stores, paid. Clicking a member opens their
 * accounts in a side panel.
 */

const fmt = (n: number) => n.toLocaleString('en-US');
const money = (n: number) => `${Math.round(n).toLocaleString('en-US')} د.ع`;

/** `+9647701234567` → `0770 123 4567`. */
const formatPhone = (phone: string | null) => {
  if (!phone) return '';
  const local = phone.replace(/^\+?964/, '0');
  return local.length === 11 ? `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}` : phone;
};

const errorMessage = (err: unknown, fallback: string) => {
  const message = (err as { response?: { data?: { message?: string | string[] } } })?.response?.data?.message;
  if (Array.isArray(message)) return message[0] ?? fallback;
  return message || fallback;
};

const CODE_RE = /^[a-z0-9](?:[a-z0-9-]{1,30}[a-z0-9])$/;

type FormState = {
  name: string;
  phone: string;
  code: string;
  monthlySalary: string;
  commissionPercent: string;
  commissionOnRenewals: boolean;
  payoutAccount: string;
};
const emptyForm: FormState = {
  name: '',
  phone: '',
  code: '',
  monthlySalary: '',
  commissionPercent: '',
  commissionOnRenewals: false,
  payoutAccount: '',
};

const TABS = [
  { key: 'members', label: 'الأعضاء' },
  { key: 'pay', label: 'الرواتب' },
] as const;

const CopyLink = ({ code }: { code: string }) => {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(salesLink(code)).catch(() => undefined);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1500);
      }}
      className={cn(
        'inline-flex h-8 items-center gap-2 rounded-full border px-3 text-xs font-bold transition',
        copied
          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
          : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:bg-white',
      )}
      aria-label="نسخ الرابط"
    >
      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
      {copied ? 'تم النسخ' : <span dir="ltr">mel.iq/?ref={code}</span>}
    </button>
  );
};

/** Accounts that went on to pay, as a thin bar and a percentage. */
const Conversion = ({ stats }: { stats: SalesStats }) => {
  const pct = stats.accounts ? Math.round((stats.paid / stats.accounts) * 100) : 0;
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100">
        <div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs font-bold tabular-nums text-slate-500">{pct}%</span>
    </div>
  );
};

const Summary = ({ members }: { members: SalesMember[] }) => {
  const sum = (key: keyof SalesStats) => members.reduce((n, m) => n + m.stats[key], 0);
  const items = [
    { label: 'أعضاء', value: fmt(members.filter((m) => m.active).length) },
    { label: 'حسابات', value: fmt(sum('accounts')) },
    { label: 'متاجر', value: fmt(sum('withStore')) },
    { label: 'دفعوا', value: fmt(sum('paid')) },
    { label: 'المبلغ', value: money(sum('revenue')), green: true },
  ];
  return (
    <div className="flex flex-wrap divide-x divide-x-reverse divide-slate-100 rounded-2xl border border-slate-200 bg-white">
      {items.map((item) => (
        <div key={item.label} className="min-w-[110px] flex-1 px-5 py-3">
          <p className="text-xs font-bold text-slate-500">{item.label}</p>
          <p className={cn('mt-0.5 text-lg font-black tabular-nums', item.green ? 'text-emerald-600' : 'text-slate-900')}>{item.value}</p>
        </div>
      ))}
    </div>
  );
};

const SalesTeam = () => {
  const [tab, setTab] = useState<(typeof TABS)[number]['key']>('members');
  const [members, setMembers] = useState<SalesMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [editing, setEditing] = useState<SalesMember | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [formError, setFormError] = useState('');
  const [toRemove, setToRemove] = useState<SalesMember | null>(null);

  const [viewing, setViewing] = useState<SalesMember | null>(null);
  const [accounts, setAccounts] = useState<SalesAccount[] | null>(null);

  const load = useCallback(async () => {
    setError('');
    try {
      const result = await salesTeamService.members({});
      setMembers(result.data ?? []);
    } catch (err) {
      setError(errorMessage(err, 'تعذر تحميل فريق المبيعات'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openAccounts = async (member: SalesMember) => {
    setViewing(member);
    setAccounts(null);
    try {
      const result = await salesTeamService.accounts({ memberId: member.id, page: 1, pageSize: 100 });
      setAccounts(result.data ?? []);
    } catch (err) {
      setAccounts([]);
      setError(errorMessage(err, 'تعذر تحميل الحسابات'));
    }
  };

  const openForm = (member: SalesMember | null) => {
    setEditing(member);
    setForm(
      member
        ? {
            name: member.name,
            phone: member.phone ?? '',
            code: member.code,
            monthlySalary: member.monthlySalary ? String(member.monthlySalary) : '',
            commissionPercent: member.commissionPercent ? String(member.commissionPercent) : '',
            commissionOnRenewals: member.commissionOnRenewals,
            payoutAccount: member.payoutAccount ?? '',
          }
        : emptyForm,
    );
    setFormError('');
    setShowForm(true);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const name = form.name.trim();
    const code = form.code.trim().toLowerCase();
    if (!name) {
      setFormError('الاسم مطلوب');
      return;
    }
    if (code && !CODE_RE.test(code)) {
      setFormError('الرمز: 3 إلى 32 حرفاً إنجليزياً صغيراً أو رقماً');
      return;
    }
    const salary = Number(form.monthlySalary || 0);
    const percent = Number(form.commissionPercent || 0);
    if (!Number.isFinite(salary) || salary < 0 || !Number.isInteger(salary)) {
      setFormError('الراتب يجب أن يكون رقماً صحيحاً');
      return;
    }
    if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
      setFormError('النسبة بين 0 و 100');
      return;
    }
    const pay = {
      monthlySalary: salary,
      commissionPercent: Math.round(percent * 100) / 100,
      commissionOnRenewals: form.commissionOnRenewals,
      payoutAccount: form.payoutAccount.trim(),
    };
    try {
      if (editing) {
        await salesTeamService.update(editing.id, {
          name,
          phone: form.phone.trim(),
          ...pay,
          ...(code && code !== editing.code ? { code } : {}),
        });
      } else {
        await salesTeamService.create({
          name,
          ...(form.phone.trim() ? { phone: form.phone.trim() } : {}),
          ...pay,
          ...(code ? { code } : {}),
        });
      }
      setShowForm(false);
      await load();
    } catch (err) {
      setFormError(errorMessage(err, 'تعذر الحفظ'));
    }
  };

  const toggleActive = async (member: SalesMember) => {
    const flip = (active: boolean) =>
      setMembers((rows) => rows.map((m) => (m.id === member.id ? { ...m, active } : m)));
    flip(!member.active);
    try {
      await salesTeamService.update(member.id, { active: !member.active });
    } catch (err) {
      flip(member.active);
      setError(errorMessage(err, 'تعذر تغيير الحالة'));
    }
  };

  const handleRemove = async () => {
    if (!toRemove) return;
    try {
      await salesTeamService.remove(toRemove.id);
      await load();
    } catch (err) {
      setError(errorMessage(err, 'تعذر حذف العضو'));
    } finally {
      setToRemove(null);
    }
  };

  if (loading) return <LoadingState />;

  return (
    <div className="page-shell space-y-6 bg-[#f8fafc] text-right" dir="rtl">
      <PageHeader
        title="فريق المبيعات"
        description="رابط دعوة لكل عضو، وكل حساب يسجّل منه يُحسب له."
        icon={<Users className="h-5 w-5" />}
        action={<PrimaryActionButton onClick={() => openForm(null)}>إضافة عضو</PrimaryActionButton>}
      />

      {error && <AlertMessage>{error}</AlertMessage>}

      <div className="flex w-full gap-1 rounded-2xl border border-slate-200 bg-white p-1 sm:w-fit" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={cn(
              'h-9 flex-1 rounded-xl px-5 text-sm font-black transition sm:flex-none',
              tab === t.key ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'pay' ? (
        <SalesPayTab />
      ) : (
      <>
      {members.length > 0 && <Summary members={members} />}

      <TableShell>
        {members.length === 0 ? (
          <EmptyState
            title="لا يوجد أعضاء بعد"
            action={<PrimaryActionButton onClick={() => openForm(null)}>إضافة عضو</PrimaryActionButton>}
          />
        ) : (
          <table className="w-full min-w-[900px]">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60 text-xs text-slate-600">
                <th className="px-5 py-4 text-right">العضو</th>
                <th className="px-5 py-4 text-right">الرابط</th>
                <th className="px-5 py-4 text-right">حسابات</th>
                <th className="px-5 py-4 text-right">متاجر</th>
                <th className="px-5 py-4 text-right">دفعوا</th>
                <th className="px-5 py-4 text-right">التحويل</th>
                <th className="px-5 py-4 text-right">المبلغ</th>
                <th className="px-5 py-4 text-right">مفعل</th>
                <th className="px-5 py-4 text-right">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {members.map((member) => (
                <tr key={member.id} className={cn('text-sm text-slate-700 hover:bg-slate-50/70', !member.active && 'text-slate-400')}>
                  <td className="px-5 py-3" data-card="title">
                    <button type="button" onClick={() => void openAccounts(member)} className={cn('flex items-center gap-3 text-right', !member.active && 'opacity-50')}>
                      <UserAvatar team seed={member.id} className="size-9" />
                      <span>
                        <span className="block font-black text-slate-950 hover:underline">{member.name}</span>
                        {member.phone && <span className="block text-xs text-slate-500" dir="ltr">{formatPhone(member.phone)}</span>}
                      </span>
                    </button>
                  </td>
                  <td className="px-5 py-3">
                    <CopyLink code={member.code} />
                  </td>
                  <td className="px-5 py-3 font-bold tabular-nums">{fmt(member.stats.accounts)}</td>
                  <td className="px-5 py-3 font-bold tabular-nums">{fmt(member.stats.withStore)}</td>
                  <td className="px-5 py-3 font-bold tabular-nums">{fmt(member.stats.paid)}</td>
                  <td className="px-5 py-3"><Conversion stats={member.stats} /></td>
                  <td className={cn('px-5 py-3 font-bold tabular-nums', member.stats.revenue > 0 ? 'text-emerald-600' : 'text-slate-400')}>
                    {member.stats.revenue > 0 ? money(member.stats.revenue) : '—'}
                  </td>
                  <td className="px-5 py-3">
                    <StatusSwitch active={member.active} label={`تفعيل رابط ${member.name}`} onClick={() => void toggleActive(member)} />
                  </td>
                  <td className="px-5 py-3">
                    <RowMenu label={`خيارات ${member.name}`}>
                      {(close) => (
                        <>
                          <MenuItem icon={<Users className="h-4 w-4" />} label="الحسابات" onClick={() => { close(); void openAccounts(member); }} />
                          <MenuItem icon={<Pencil className="h-4 w-4" />} label="تعديل" onClick={() => { close(); openForm(member); }} />
                          <MenuItem icon={<Trash2 className="h-4 w-4" />} label="حذف" tone="danger" onClick={() => { close(); setToRemove(member); }} />
                        </>
                      )}
                    </RowMenu>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </TableShell>
      </>
      )}

      {viewing && (
        <SideDrawer
          title={viewing.name}
          subtitle={`${fmt(viewing.stats.accounts)} حساب · ${fmt(viewing.stats.paid)} دفعوا`}
          icon={<Users className="h-6 w-6" />}
          maxWidth="max-w-xl"
          onClose={() => setViewing(null)}
        >
          <div className="mb-4">
            <CopyLink code={viewing.code} />
          </div>
          {accounts === null ? (
            <p className="py-8 text-center text-sm text-slate-400">جاري التحميل…</p>
          ) : accounts.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">لم يسجّل أحد من هذا الرابط بعد</p>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-100">
              {accounts.map((account) => {
                const store = account.stores[0];
                return (
                  <li key={account.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                    <UserAvatar seed={account.id} className="size-9" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-black text-slate-900">{account.name || formatPhone(account.phone)}</p>
                      {store ? (
                        <Link to={`/dashboard/stores/${store.id}`} className="block truncate text-xs text-slate-500 hover:underline">
                          {store.name || store.subdomain}
                        </Link>
                      ) : (
                        <p className="text-xs text-slate-400">بدون متجر</p>
                      )}
                    </div>
                    <span className={cn('shrink-0 rounded-full px-2.5 py-1 text-xs font-bold', account.paid > 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500')}>
                      {account.paid > 0 ? money(account.paid) : 'لم يدفع'}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </SideDrawer>
      )}

      {showForm && (
        <DrawerForm onSubmit={handleSubmit}>
          <SideDrawer
            title={editing ? 'تعديل العضو' : 'إضافة عضو'}
            icon={<Users className="h-6 w-6" />}
            maxWidth="max-w-md"
            onClose={() => setShowForm(false)}
            footer={<DrawerFooter onCancel={() => setShowForm(false)} submitLabel={editing ? 'حفظ' : 'إضافة'} />}
          >
            <div className="grid grid-cols-1 gap-5">
              <FormField label="الاسم" value={form.name} required onChange={(value) => setForm((f) => ({ ...f, name: value }))} />
              <FormField label="الهاتف" value={form.phone} type="tel" onChange={(value) => setForm((f) => ({ ...f, phone: value }))} />
              <div>
                <FormField
                  label="رمز الرابط"
                  value={form.code}
                  placeholder={editing ? undefined : 'تلقائي'}
                  onChange={(value) => setForm((f) => ({ ...f, code: value }))}
                />
                <p className="mt-2 text-xs text-slate-500" dir="ltr">{salesLink(form.code.trim().toLowerCase() || '…')}</p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  label="الراتب الشهري (د.ع)"
                  value={form.monthlySalary}
                  type="number"
                  placeholder="0"
                  onChange={(value) => setForm((f) => ({ ...f, monthlySalary: value }))}
                />
                <FormField
                  label="العمولة %"
                  value={form.commissionPercent}
                  type="number"
                  placeholder="0"
                  onChange={(value) => setForm((f) => ({ ...f, commissionPercent: value }))}
                />
              </div>
              <div>
                <SwitchField
                  label="العمولة على التجديدات أيضاً"
                  checked={form.commissionOnRenewals}
                  onChange={(checked) => setForm((f) => ({ ...f, commissionOnRenewals: checked }))}
                />
                <p className="mt-2 text-xs text-slate-500">
                  {form.commissionOnRenewals
                    ? 'كل دفعة اشتراك من حساباته: الأولى والتجديدات وتغيير الباقة.'
                    : 'أول فاتورة مدفوعة لكل حساب فقط.'}
                </p>
              </div>
              <FormField
                label="حساب التحويل"
                value={form.payoutAccount}
                placeholder="رقم زين كاش أو بطاقة"
                onChange={(value) => setForm((f) => ({ ...f, payoutAccount: value }))}
              />
              {formError && <AlertMessage>{formError}</AlertMessage>}
            </div>
          </SideDrawer>
        </DrawerForm>
      )}

      {toRemove && (
        <ConfirmDeleteModal
          title="حذف العضو"
          description={
            toRemove.stats.accounts > 0
              ? 'لديه حسابات مسجلة، لذا أوقف رابطه بدلاً من الحذف.'
              : `سيتوقف رابط ${toRemove.name} عن العمل.`
          }
          onClose={() => setToRemove(null)}
          onConfirm={handleRemove}
        />
      )}
    </div>
  );
};

export default SalesTeam;
