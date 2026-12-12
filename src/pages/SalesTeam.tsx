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
  TableShell,
} from '@/components/dashboard';
import { cn } from '@/lib/utils';
import {
  salesLink,
  salesTeamService,
  type SalesAccount,
  type SalesMember,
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

type FormState = { name: string; phone: string; code: string };
const emptyForm: FormState = { name: '', phone: '', code: '' };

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
      className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-slate-900"
      aria-label="نسخ الرابط"
    >
      {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
      <span dir="ltr">mel.iq/?ref={code}</span>
    </button>
  );
};

const SalesTeam = () => {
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
    setForm(member ? { name: member.name, phone: member.phone ?? '', code: member.code } : emptyForm);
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
    try {
      if (editing) {
        await salesTeamService.update(editing.id, {
          name,
          phone: form.phone.trim(),
          ...(code && code !== editing.code ? { code } : {}),
        });
      } else {
        await salesTeamService.create({
          name,
          ...(form.phone.trim() ? { phone: form.phone.trim() } : {}),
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

      <TableShell>
        {members.length === 0 ? (
          <EmptyState
            title="لا يوجد أعضاء بعد"
            action={<PrimaryActionButton onClick={() => openForm(null)}>إضافة عضو</PrimaryActionButton>}
          />
        ) : (
          <table className="w-full min-w-[760px]">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60 text-xs text-slate-600">
                <th className="px-5 py-4 text-right">العضو</th>
                <th className="px-5 py-4 text-right">الرابط</th>
                <th className="px-5 py-4 text-right">حسابات</th>
                <th className="px-5 py-4 text-right">متاجر</th>
                <th className="px-5 py-4 text-right">دفعوا</th>
                <th className="px-5 py-4 text-right">المبلغ</th>
                <th className="px-5 py-4 text-right">مفعل</th>
                <th className="px-5 py-4 text-right">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {members.map((member) => (
                <tr key={member.id} className={cn('text-sm text-slate-700 hover:bg-slate-50/70', !member.active && 'text-slate-400')}>
                  <td className="px-5 py-3" data-card="title">
                    <button type="button" onClick={() => void openAccounts(member)} className="text-right font-black text-slate-950 hover:underline">
                      {member.name}
                    </button>
                  </td>
                  <td className="px-5 py-3">
                    <CopyLink code={member.code} />
                  </td>
                  <td className="px-5 py-3 font-bold tabular-nums">{fmt(member.stats.accounts)}</td>
                  <td className="px-5 py-3 font-bold tabular-nums">{fmt(member.stats.withStore)}</td>
                  <td className="px-5 py-3 font-bold tabular-nums">{fmt(member.stats.paid)}</td>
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
                    <div className="min-w-0">
                      <p className="truncate font-black text-slate-900">{account.name || formatPhone(account.phone)}</p>
                      {store ? (
                        <Link to={`/dashboard/stores/${store.id}`} className="block truncate text-xs text-slate-500 hover:underline">
                          {store.name || store.subdomain}
                        </Link>
                      ) : (
                        <p className="text-xs text-slate-400">بدون متجر</p>
                      )}
                    </div>
                    <span className={cn('shrink-0 text-xs font-bold', account.paid > 0 ? 'text-emerald-600' : 'text-slate-400')}>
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
