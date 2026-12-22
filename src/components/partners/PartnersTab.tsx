import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { BadgeCheck, Check, Copy, Gift, Pencil, Send, ShieldCheck, UserCog, UserPlus } from 'lucide-react';
import {
  AlertMessage,
  DrawerFooter,
  DrawerForm,
  EmptyState,
  Figure,
  FormField,
  MenuItem,
  PrimaryActionButton,
  RowMenu,
  Segmented,
  SelectField,
  SideDrawer,
  StatusSwitch,
  SwitchField,
  TableShell,
  TableSkeleton,
} from '@/components/dashboard';
import { UserAvatar } from '@/components/UserAvatar';
import { cn } from '@/lib/utils';
import {
  errorMessage,
  fmt,
  money,
  PARTNER_STATUS_LABEL,
  PARTNER_TYPE_LABEL,
  partnersService,
  type Partner,
  type PartnerInviteResult,
  type PartnerPatch,
  type PartnerStatus,
  type PartnerType,
  policyLine,
  type Policy,
} from '@/services/partnersService';
import { PartnerInviteDialog } from './PartnerInviteDialog';
import { HeadRow, Pill, ReasonForm, Td, Th } from './shared';
import { useCanManagePartners } from './useCanManagePartners';

const statusTone = (s: PartnerStatus) => (s === 'ACTIVE' ? 'green' : s === 'SUSPENDED' ? 'amber' : s === 'TERMINATED' || s === 'REJECTED' ? 'red' : 'grey');

/** The kinds of partner offered when adding one; regional managers come with teams (phase 4). */
const TYPES: PartnerType[] = ['FIELD_REP', 'INFLUENCER', 'AFFILIATE', 'BUSINESS_PARTNER', 'AGENCY'];

const PAYOUT_METHODS = [
  { value: '', label: '—' },
  { value: 'ZAIN_CASH', label: 'زين كاش' },
  { value: 'QI_CARD', label: 'كي كارد' },
  { value: 'BANK', label: 'تحويل بنكي' },
  { value: 'CASH', label: 'نقداً' },
  { value: 'OTHER', label: 'أخرى' },
];

type Section = 'basic' | 'terms' | 'payout';
type Form = {
  name: string;
  phone: string;
  type: PartnerType;
  status: PartnerStatus;
  code: string;
  note: string;
  policyId: string;
  monthlySalary: string;
  trialDays: string;
  payoutMethod: string;
  payoutAccount: string;
  homeGovernorate: string;
  workArea: string;
  contractStart: string;
  contractEnd: string;
};

const EMPTY: Form = {
  name: '',
  phone: '',
  type: 'FIELD_REP',
  status: 'ACTIVE',
  code: '',
  note: '',
  policyId: '',
  monthlySalary: '',
  trialDays: '',
  payoutMethod: '',
  payoutAccount: '',
  homeGovernorate: '',
  workArea: '',
  contractStart: '',
  contractEnd: '',
};

const formOf = (p: Partner): Form => ({
  name: p.name,
  phone: p.phone ?? '',
  type: p.type,
  status: p.status,
  code: p.code,
  note: p.note ?? '',
  policyId: p.policyId ?? '',
  monthlySalary: p.monthlySalary ? String(p.monthlySalary) : '',
  trialDays: p.trialDays == null ? '' : String(p.trialDays),
  payoutMethod: p.payoutMethod ?? '',
  payoutAccount: p.payoutAccount ?? '',
  homeGovernorate: p.homeGovernorate ?? '',
  workArea: p.workArea ?? '',
  contractStart: p.contractStart?.slice(0, 10) ?? '',
  contractEnd: p.contractEnd?.slice(0, 10) ?? '',
});

const CopyLink = ({ link, code }: { link: string; code: string }) => {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(link).catch(() => undefined);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1500);
      }}
      className={cn(
        'inline-flex h-7 max-w-full items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition',
        copied ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-zinc-200 bg-zinc-50 text-zinc-600 hover:border-zinc-300 hover:bg-white',
      )}
      aria-label="نسخ الرابط"
    >
      {copied ? <Check className="size-3.5 shrink-0" /> : <Copy className="size-3.5 shrink-0" />}
      {copied ? 'تم النسخ' : <span dir="ltr" className="truncate">{code}</span>}
    </button>
  );
};

/**
 * Everyone who brings merchants to Mel, in one list: sales reps, influencers,
 * business partners… Each has a type and its own terms (commission policy,
 * salary, trial days), so the sales team is simply partners of type
 * «مندوب مبيعات» on whichever policy the owner picks for them.
 */
export const PartnersTab = () => {
  const canManage = useCanManagePartners();
  const [rows, setRows] = useState<Partner[] | null>(null);
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<'ALL' | PartnerType>('ALL');
  const [editing, setEditing] = useState<Partner | 'new' | null>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [section, setSection] = useState<Section>('basic');
  const [formError, setFormError] = useState('');
  const [verifying, setVerifying] = useState<Partner | null>(null);
  const [bonus, setBonus] = useState<Partner | null>(null);
  const [bonusAmount, setBonusAmount] = useState('');
  const [bonusKind, setBonusKind] = useState<'BONUS' | 'ADMIN_ADJUSTMENT'>('BONUS');
  /** Send the invitation on WhatsApp right after adding (needs a phone). */
  const [sendInvite, setSendInvite] = useState(true);
  /** Whether Mel's number can send it now (Warid set up, template approved by Meta). */
  const [inviteReady, setInviteReady] = useState(false);
  const [invite, setInvite] = useState<{ partner: Partner; isNew: boolean; result: PartnerInviteResult | null } | null>(null);

  const load = useCallback(async () => {
    try {
      const [data, list] = await Promise.all([partnersService.partners(), partnersService.policies()]);
      // Join page requests live in their own tab until approved.
      setRows(data.filter((p) => p.status !== 'PENDING'));
      setPolicies(list);
    } catch (err) {
      setError(errorMessage(err, 'تعذر تحميل الشركاء'));
      setRows([]);
    }
  }, []);
  useEffect(() => {
    // Fetch after paint.
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);
  useEffect(() => {
    partnersService
      .inviteReadiness()
      .then((r) => setInviteReady(r.ready))
      .catch(() => setInviteReady(false));
  }, []);

  const standard = policies.find((p) => p.code === 'STANDARD');
  const policyOf = (id: string | null) => policies.find((p) => p.id === id) ?? standard;
  const policyOptions = useMemo(
    // The old sales team's 5% + 15% is only for merchants the legacy import
    // moved; a partner already on it keeps it, nobody new is put on it.
    () =>
      policies
        .filter((p) => p.code !== 'LEGACY' || p.id === form.policyId)
        .map((p) => ({ value: p.code === 'STANDARD' ? '' : p.id, label: policyLine(p) })),
    [policies, form.policyId],
  );

  const counts = useMemo(() => {
    const c: Partial<Record<PartnerType, number>> = {};
    for (const r of rows ?? []) c[r.type] = (c[r.type] ?? 0) + 1;
    return c;
  }, [rows]);
  const filters = [
    { key: 'ALL' as const, label: `كل الأنواع (${fmt(rows?.length ?? 0)})` },
    ...(Object.keys(counts) as PartnerType[]).map((t) => ({ key: t, label: `${PARTNER_TYPE_LABEL[t]} (${fmt(counts[t] ?? 0)})` })),
  ];
  const shown = (rows ?? []).filter((r) => filter === 'ALL' || r.type === filter);

  const openNew = () => {
    setEditing('new');
    setForm({ ...EMPTY, type: filter === 'ALL' ? 'FIELD_REP' : filter });
    setSendInvite(true);
    setSection('basic');
    setFormError('');
  };
  const openEdit = (p: Partner) => {
    setEditing(p);
    setForm(formOf(p));
    setSection('basic');
    setFormError('');
  };
  const close = () => setEditing(null);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!editing) return;
    const salary = Number(form.monthlySalary || 0);
    const trial = form.trialDays.trim() === '' ? null : Number(form.trialDays);
    const code = form.code.trim().toLowerCase();
    if (!form.name.trim()) {
      setSection('basic');
      return setFormError('اكتب الاسم');
    }
    if (code && !/^[a-z0-9](?:[a-z0-9-]{1,30}[a-z0-9])$/.test(code)) {
      setSection('basic');
      return setFormError('رمز الرابط: 3 إلى 32 حرفاً إنجليزياً صغيراً أو أرقاماً أو شرطة');
    }
    if (!Number.isInteger(salary) || salary < 0) {
      setSection('terms');
      return setFormError('الراتب رقم صحيح');
    }
    if (trial !== null && (!Number.isInteger(trial) || trial < 0 || trial > 365)) {
      setSection('terms');
      return setFormError('أيام التجربة بين 0 و 365');
    }
    const body: PartnerPatch & { name: string; type: PartnerType } = {
      name: form.name.trim(),
      phone: form.phone.trim() || null,
      note: form.note.trim() || null,
      type: form.type,
      policyId: form.policyId || null,
      monthlySalary: salary,
      trialDays: trial,
      payoutMethod: form.payoutMethod || null,
      payoutAccount: form.payoutAccount.trim() || null,
      homeGovernorate: form.homeGovernorate.trim() || null,
      workArea: form.workArea.trim() || null,
      contractStart: form.contractStart || null,
      contractEnd: form.contractEnd || null,
    };
    try {
      if (editing === 'new') {
        const withInvite = sendInvite && Boolean(body.phone);
        const created = await partnersService.createPartner({ ...body, ...(code ? { code } : {}), ...(withInvite ? { sendInvite: true } : {}) });
        if (withInvite) setInvite({ partner: created, isNew: true, result: created.whatsapp ?? { sent: false, reason: 'failed' } });
      } else
        await partnersService.updatePartner(editing.id, {
          ...body,
          ...(code && code !== editing.code ? { code } : {}),
          ...(form.status !== editing.status ? { status: form.status } : {}),
        });
      close();
      await load();
    } catch (err) {
      setFormError(errorMessage(err, 'تعذر الحفظ'));
    }
  };

  const sendInviteTo = async (p: Partner) => {
    setInvite({ partner: p, isNew: false, result: null });
    let result: PartnerInviteResult;
    try {
      result = await partnersService.invite(p.id);
    } catch {
      result = { sent: false, reason: 'failed' };
    }
    setInvite((current) => (current?.partner.id === p.id ? { ...current, result } : current));
  };

  const toggle = async (p: Partner) => {
    try {
      await partnersService.updatePartner(p.id, { status: p.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE' });
      await load();
    } catch (err) {
      setError(errorMessage(err, 'تعذر الحفظ'));
    }
  };

  if (!rows) return <TableSkeleton />;

  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }));
  const chosenPolicy = policyOf(form.policyId || null);

  return (
    <div className="space-y-4">
      {error && <AlertMessage>{error}</AlertMessage>}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <select
          aria-label="نوع الشريك"
          value={filter}
          onChange={(e) => setFilter(e.target.value as 'ALL' | PartnerType)}
          className="h-9 rounded-xl border border-zinc-200 bg-white pe-8 ps-3 text-[13px] font-medium text-zinc-700 outline-none hover:border-zinc-300 focus:border-zinc-300"
        >
          {filters.map((f) => (
            <option key={f.key} value={f.key}>{f.label}</option>
          ))}
        </select>
        {canManage && (
          <PrimaryActionButton onClick={openNew}>
            <UserPlus className="size-4" />
            إضافة شريك
          </PrimaryActionButton>
        )}
      </div>

      <TableShell>
        {shown.length === 0 ? (
          <EmptyState kind="people" title="لا يوجد شركاء بعد" hint="أضف مندوب مبيعات أو مؤثراً، وكل واحد يأخذ رابط دعوة خاصاً به." />
        ) : (
          <table className="w-full table-fixed text-[13px]">
            <colgroup>
              <col />
              <col className="w-[120px]" />
              <col className="w-[150px]" />
              <col className="w-[200px]" />
              <col className="w-[70px]" />
              <col className="w-[130px]" />
              <col className="w-[130px]" />
              <col className="w-[110px]" />
              <col className="w-[52px]" />
            </colgroup>
            <HeadRow>
              <Th>الشريك</Th>
              <Th>النوع</Th>
              <Th>الرابط</Th>
              <Th>الشروط</Th>
              <Th>التجار</Th>
              <Th>الرصيد</Th>
              <Th>المدفوع</Th>
              <Th>نشط</Th>
              <Th />
            </HeadRow>
            <tbody className="divide-y divide-zinc-100">
              {shown.map((p) => {
                const policy = policyOf(p.policyId);
                const balance = p.pending + p.approved;
                return (
                  <tr key={p.id} className="text-zinc-700 hover:bg-zinc-50/70">
                    <Td>
                      <button type="button" onClick={canManage ? () => openEdit(p) : undefined} disabled={!canManage} title={canManage ? undefined : 'التعديل للمالك ومن يملك صلاحية إدارة الشركاء'} className="flex min-w-0 items-center gap-3 text-start disabled:cursor-default" data-card="title">
                        <UserAvatar team seed={p.id} className="size-8 shrink-0" />
                        <span className="min-w-0">
                          <span className="flex min-w-0 items-center gap-1 font-medium text-zinc-950">
                            <span className="truncate">{p.name}</span>
                            {p.identityVerifiedAt && <BadgeCheck className="size-4 shrink-0 text-emerald-600" aria-label="هوية مؤكدة" />}
                          </span>
                          <span className="block text-xs text-zinc-500" dir="ltr">{p.publicId ?? '—'}</span>
                        </span>
                      </button>
                    </Td>
                    <Td>
                      <Pill tone={statusTone(p.status)}>{PARTNER_TYPE_LABEL[p.type]}</Pill>
                    </Td>
                    <Td>
                      <CopyLink link={p.link} code={p.code} />
                    </Td>
                    <Td>
                      <span className="block truncate text-zinc-800">{policy?.name ?? 'القياسية'}</span>
                      <span className="block truncate text-xs text-zinc-500">
                        {p.monthlySalary ? `راتب ${money(p.monthlySalary)}` : 'بدون راتب'}
                        {p.trialDays != null ? ` · تجربة ${p.trialDays} يوم` : ''}
                      </span>
                    </Td>
                    <Td className="tabular-nums">{fmt(p.merchants)}</Td>
                    <Td>{balance ? <Figure value={money(balance)} tone="amber" /> : <span className="text-zinc-400 tabular-nums">0</span>}</Td>
                    {/* 0, like the summary above: «—» read as "unknown". */}
                    <Td>{p.paid ? <Figure value={money(p.paid)} tone="green" /> : <span className="text-zinc-400 tabular-nums">0</span>}</Td>
                    <Td>
                      {p.status === 'TERMINATED' || p.status === 'REJECTED' ? (
                        <Pill tone="red">{PARTNER_STATUS_LABEL[p.status]}</Pill>
                      ) : canManage ? (
                        <StatusSwitch active={p.status === 'ACTIVE'} label={`تشغيل ${p.name}`} onClick={() => void toggle(p)} />
                      ) : (
                        <Pill tone={statusTone(p.status)}>{PARTNER_STATUS_LABEL[p.status]}</Pill>
                      )}
                    </Td>
                    <Td>
                      {canManage && (
                      <RowMenu label={`خيارات ${p.name}`}>
                        {(closeMenu) => (
                          <>
                            <MenuItem icon={<Pencil className="h-4 w-4" />} label="تعديل" onClick={() => { closeMenu(); openEdit(p); }} />
                            {p.status === 'ACTIVE' && p.phone && (
                              <MenuItem icon={<Send className="h-4 w-4 rtl:-scale-x-100" />} label="إرسال دعوة واتساب" onClick={() => { closeMenu(); void sendInviteTo(p); }} />
                            )}
                            <MenuItem icon={<ShieldCheck className="h-4 w-4" />} label={p.identityVerifiedAt ? 'إلغاء تأكيد الهوية' : 'تأكيد الهوية'} onClick={() => { closeMenu(); setVerifying(p); }} />
                            <MenuItem icon={<Gift className="h-4 w-4" />} label="مكافأة أو تعديل" onClick={() => { closeMenu(); setBonusAmount(''); setBonusKind('BONUS'); setBonus(p); }} />
                          </>
                        )}
                      </RowMenu>
                      )}
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </TableShell>

      {editing && (
        <DrawerForm onSubmit={save}>
          <SideDrawer
            title={editing === 'new' ? 'إضافة شريك' : editing.name}
            subtitle={editing === 'new' ? 'يأخذ رابط دعوة خاصاً به' : (editing.publicId ?? undefined)}
            icon={editing === 'new' ? <UserPlus className="h-6 w-6" /> : <UserCog className="h-6 w-6" />}
            maxWidth="max-w-md"
            onClose={close}
            footer={<DrawerFooter onCancel={close} submitLabel={editing === 'new' ? 'إضافة' : 'حفظ'} />}
          >
            <Segmented
              className="mb-5 w-full"
              value={section}
              onChange={setSection}
              options={[
                { key: 'basic', label: 'الأساس' },
                { key: 'terms', label: 'الشروط' },
                { key: 'payout', label: 'الدفع والعقد' },
              ]}
            />
            {section === 'basic' && (
              <div className="grid grid-cols-1 gap-4">
                <FormField label="الاسم" value={form.name} required onChange={(v) => set({ name: v })} />
                <div className="grid grid-cols-2 gap-4">
                  <SelectField label="النوع" value={form.type} options={TYPES.map((t) => ({ value: t, label: PARTNER_TYPE_LABEL[t] }))} onChange={(v) => set({ type: v as PartnerType })} />
                  <FormField label="رقم الهاتف" value={form.phone} placeholder="07xxxxxxxxx" onChange={(v) => set({ phone: v })} />
                </div>
                <FormField label="رمز الرابط" value={form.code} placeholder={editing === 'new' ? 'يُنشأ تلقائياً' : ''} onChange={(v) => set({ code: v })} />
                <p className="-mt-2 text-xs text-zinc-500" dir="ltr">mel.iq/?ref={form.code.trim().toLowerCase() || '…'}</p>
                <FormField label="ملاحظة" value={form.note} onChange={(v) => set({ note: v })} />
                <p className="text-xs text-zinc-500">رقم الهاتف هو ما يدخل به الشريك إلى لوحته على mel.iq/partners.</p>
                {editing === 'new' && form.phone.trim() && (
                  <>
                    <SwitchField label="إرسال الدعوة على واتساب" checked={sendInvite} onChange={setSendInvite} />
                    {sendInvite && (
                      <p className="-mt-2 text-xs text-zinc-500">
                        {inviteReady
                          ? 'تصله رسالة من رقم ميل فيها رابطه الخاص وطريقة دخوله إلى لوحته.'
                          : 'بعد الإضافة تظهر لك رسالة الدعوة لترسلها من واتساب الخاص بك، إلى أن تجهز رسالة ميل في وارد.'}
                      </p>
                    )}
                  </>
                )}
              </div>
            )}
            {section === 'terms' && (
              <div className="grid grid-cols-1 gap-4">
                <SelectField label="سياسة العمولة" value={form.policyId} options={policyOptions} onChange={(v) => set({ policyId: v })} />
                {chosenPolicy?.current?.values && (
                  <p className="-mt-2 text-xs text-zinc-500">
                    {chosenPolicy.current.values.legacy
                      ? `${chosenPolicy.current.values.signupPercent}% من سعر الباقة عند فتح المتجر + ${chosenPolicy.current.values.legacySubscriptionPercent}% من أول اشتراك.`
                      : `${chosenPolicy.current.values.signupPercent}% عند التسجيل، ثم ${chosenPolicy.current.values.monthlyPercent}% / ${chosenPolicy.current.values.quarterlyPercent}% / ${chosenPolicy.current.values.yearlyPercent}% من أول اشتراك (شهري / 3 أشهر / سنوي). تُعدّل النسب من تبويب «السياسة».`}
                  </p>
                )}
                <div className="grid grid-cols-2 gap-4">
                  <FormField label="الراتب الشهري (د.ع)" type="number" placeholder="0" value={form.monthlySalary} onChange={(v) => set({ monthlySalary: v })} />
                  <FormField
                    label="أيام التجربة"
                    type="number"
                    placeholder={`${chosenPolicy?.current?.values.trialDays ?? 14} (من السياسة)`}
                    value={form.trialDays}
                    onChange={(v) => set({ trialDays: v })}
                  />
                </div>
                <p className="text-xs text-zinc-500">أيام التجربة تخص التجار الذين يجلبهم هذا الشريك. اتركها فارغة لتتبع السياسة.</p>
              </div>
            )}
            {section === 'payout' && (
              <div className="grid grid-cols-2 gap-4">
                <SelectField label="طريقة الدفع" value={form.payoutMethod} options={PAYOUT_METHODS} onChange={(v) => set({ payoutMethod: v })} />
                <FormField label="حساب التحويل" value={form.payoutAccount} onChange={(v) => set({ payoutAccount: v })} />
                <FormField label="المحافظة" value={form.homeGovernorate} onChange={(v) => set({ homeGovernorate: v })} />
                <FormField label="منطقة العمل" value={form.workArea} onChange={(v) => set({ workArea: v })} />
                <FormField label="بداية العقد" type="date" value={form.contractStart} onChange={(v) => set({ contractStart: v })} />
                <FormField label="نهاية العقد" type="date" value={form.contractEnd} onChange={(v) => set({ contractEnd: v })} />
                <p className="col-span-2 text-xs text-zinc-500">نهاية العقد تدفع كامل الرصيد في كشف أخير حتى لو أقل من الحد الأدنى.</p>
              </div>
            )}
            {editing !== 'new' && section === 'payout' && (
              <div className="mt-4">
                <SelectField
                  label="الحالة"
                  value={form.status}
                  options={(['ACTIVE', 'SUSPENDED', 'TERMINATED'] as PartnerStatus[]).map((value) => ({ value, label: PARTNER_STATUS_LABEL[value] }))}
                  onChange={(v) => set({ status: v as PartnerStatus })}
                />
              </div>
            )}
            {formError && <div className="mt-4"><AlertMessage>{formError}</AlertMessage></div>}
          </SideDrawer>
        </DrawerForm>
      )}

      {verifying && (
        <ReasonForm
          title={verifying.identityVerifiedAt ? 'إلغاء تأكيد الهوية' : 'تأكيد الهوية وحساب الدفع'}
          submitLabel={verifying.identityVerifiedAt ? 'إلغاء التأكيد' : 'تم التحقق'}
          reasonLabel="ما الذي تم فحصه"
          onClose={() => setVerifying(null)}
          onSubmit={async (note) => {
            await partnersService.verifyIdentity(verifying.id, !verifying.identityVerifiedAt, note);
            await load();
          }}
        >
          <p className="flex items-start gap-2 text-sm text-zinc-600">
            <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            لا يُدفع لأي شريك قبل التحقق من هويته وأن حساب التحويل باسمه.
          </p>
        </ReasonForm>
      )}

      {bonus && (
        <ReasonForm
          title={`مكافأة أو تعديل: ${bonus.name}`}
          submitLabel="إضافة"
          onClose={() => setBonus(null)}
          onSubmit={async (reason) => {
            await partnersService.adjust(bonus.id, { amount: Math.round(Number(bonusAmount)), kind: bonusKind, reason });
            await load();
          }}
        >
          <SelectField
            label="النوع"
            value={bonusKind}
            options={[
              { value: 'BONUS', label: 'مكافأة' },
              { value: 'ADMIN_ADJUSTMENT', label: 'تعديل (يقبل السالب)' },
            ]}
            onChange={(v) => setBonusKind(v as 'BONUS' | 'ADMIN_ADJUSTMENT')}
          />
          <FormField label="المبلغ (د.ع)" type="number" value={bonusAmount} required onChange={setBonusAmount} />
        </ReasonForm>
      )}
      {invite && (
        <PartnerInviteDialog partner={invite.partner} isNew={invite.isNew} result={invite.result} onClose={() => setInvite(null)} />
      )}
    </div>
  );
};
