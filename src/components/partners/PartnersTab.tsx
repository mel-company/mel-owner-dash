import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { BadgeCheck, Gift, Pencil, ShieldCheck, UserCog } from 'lucide-react';
import {
  AlertMessage,
  DrawerFooter,
  DrawerForm,
  EmptyState,
  FormField,
  MenuItem,
  RowMenu,
  SelectField,
  SideDrawer,
  TableShell,
} from '@/components/dashboard';
import { UserAvatar } from '@/components/UserAvatar';
import {
  errorMessage,
  fmt,
  money,
  PARTNER_STATUS_LABEL,
  PARTNER_TYPE_LABEL,
  partnersService,
  type Partner,
  type PartnerStatus,
  type PartnerType,
} from '@/services/partnersService';
import { HeadRow, Pill, ReasonForm, Td, Th } from './shared';

const statusTone = (s: PartnerStatus) => (s === 'ACTIVE' ? 'green' : s === 'SUSPENDED' ? 'amber' : s === 'TERMINATED' || s === 'REJECTED' ? 'red' : 'grey');

type Form = {
  type: PartnerType;
  status: PartnerStatus;
  homeGovernorate: string;
  workArea: string;
  payoutMethod: string;
  payoutAccount: string;
  monthlySalary: string;
  contractStart: string;
  contractEnd: string;
  trialDays: string;
};

const PAYOUT_METHODS = [
  { value: '', label: '—' },
  { value: 'ZAIN_CASH', label: 'زين كاش' },
  { value: 'QI_CARD', label: 'كي كارد' },
  { value: 'BANK', label: 'تحويل بنكي' },
  { value: 'CASH', label: 'نقداً' },
  { value: 'OTHER', label: 'أخرى' },
];

/** Partner details the ledger needs: type, status, payout, salary, contract and trial days. */
export const PartnersTab = () => {
  const [rows, setRows] = useState<Partner[] | null>(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<Partner | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [formError, setFormError] = useState('');
  const [verifying, setVerifying] = useState<Partner | null>(null);
  const [bonus, setBonus] = useState<Partner | null>(null);
  const [bonusAmount, setBonusAmount] = useState('');
  const [bonusKind, setBonusKind] = useState<'BONUS' | 'ADMIN_ADJUSTMENT'>('BONUS');

  const load = useCallback(async () => {
    try {
      const data = await partnersService.partners();
      setRows(data);
    } catch (err) {
      setError(errorMessage(err, 'تعذر تحميل الشركاء'));
      setRows([]);
    }
  }, []);
  useEffect(() => {
    // Fetch after paint (and again whenever the filter changes).
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const open = (p: Partner) => {
    setEditing(p);
    setFormError('');
    setForm({
      type: p.type,
      status: p.status,
      homeGovernorate: p.homeGovernorate ?? '',
      workArea: p.workArea ?? '',
      payoutMethod: p.payoutMethod ?? '',
      payoutAccount: p.payoutAccount ?? '',
      monthlySalary: p.monthlySalary ? String(p.monthlySalary) : '',
      contractStart: p.contractStart?.slice(0, 10) ?? '',
      contractEnd: p.contractEnd?.slice(0, 10) ?? '',
      trialDays: p.trialDays == null ? '' : String(p.trialDays),
    });
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!editing || !form) return;
    const salary = Number(form.monthlySalary || 0);
    const trial = form.trialDays.trim() === '' ? null : Number(form.trialDays);
    if (!Number.isInteger(salary) || salary < 0) return setFormError('الراتب رقم صحيح');
    if (trial !== null && (!Number.isInteger(trial) || trial < 0 || trial > 365)) return setFormError('أيام التجربة بين 0 و 365');
    try {
      await partnersService.updatePartner(editing.id, {
        type: form.type,
        status: form.status,
        homeGovernorate: form.homeGovernorate.trim() || null,
        workArea: form.workArea.trim() || null,
        payoutMethod: form.payoutMethod || null,
        payoutAccount: form.payoutAccount.trim() || null,
        monthlySalary: salary,
        contractStart: form.contractStart || null,
        contractEnd: form.contractEnd || null,
        trialDays: trial,
      });
      setEditing(null);
      await load();
    } catch (err) {
      setFormError(errorMessage(err, 'تعذر الحفظ'));
    }
  };

  if (!rows) return <p className="py-10 text-center text-sm text-zinc-400">جاري التحميل…</p>;

  return (
    <div className="space-y-4">
      {error && <AlertMessage>{error}</AlertMessage>}
      <p className="text-xs text-zinc-500">لإضافة شريك جديد أو تغيير رمز رابطه استخدم صفحة «فريق المبيعات».</p>
      <TableShell>
        {rows.length === 0 ? (
          <EmptyState kind="people" title="لا يوجد شركاء بعد" />
        ) : (
          <table className="w-full min-w-[1000px] text-sm">
            <HeadRow>
              <Th>الشريك</Th>
              <Th>النوع</Th>
              <Th>الحالة</Th>
              <Th>التجار</Th>
              <Th>معلّقة</Th>
              <Th>معتمدة</Th>
              <Th>مدفوعة</Th>
              <Th>الراتب</Th>
              <Th>الهوية</Th>
              <Th />
            </HeadRow>
            <tbody className="divide-y divide-zinc-100">
              {rows.map((p) => (
                <tr key={p.id} className="text-zinc-700 hover:bg-zinc-50/70">
                  <Td>
                    <div className="flex items-center gap-3">
                      <UserAvatar team seed={p.id} className="size-8" />
                      <span>
                        <span className="block font-semibold text-zinc-950">{p.name}</span>
                        <span className="block text-xs text-zinc-500" dir="ltr">{p.publicId ?? '—'}</span>
                      </span>
                    </div>
                  </Td>
                  <Td>{PARTNER_TYPE_LABEL[p.type]}</Td>
                  <Td><Pill tone={statusTone(p.status)}>{PARTNER_STATUS_LABEL[p.status]}</Pill></Td>
                  <Td className="font-medium tabular-nums">{fmt(p.merchants)}</Td>
                  <Td className="tabular-nums text-zinc-500">{p.pending ? money(p.pending) : '—'}</Td>
                  <Td className="font-medium tabular-nums">{p.approved ? money(p.approved) : '—'}</Td>
                  <Td className="font-medium tabular-nums text-emerald-600">{p.paid ? money(p.paid) : '—'}</Td>
                  <Td className="tabular-nums">{p.monthlySalary ? money(p.monthlySalary) : '—'}</Td>
                  <Td>{p.identityVerifiedAt ? <Pill tone="green">تم التحقق</Pill> : <Pill tone="grey">لم يتحقق</Pill>}</Td>
                  <Td>
                    <RowMenu label={`خيارات ${p.name}`}>
                      {(close) => (
                        <>
                          <MenuItem icon={<Pencil className="h-4 w-4" />} label="تعديل" onClick={() => { close(); open(p); }} />
                          <MenuItem icon={<ShieldCheck className="h-4 w-4" />} label={p.identityVerifiedAt ? 'إلغاء التحقق' : 'تحقق الهوية'} onClick={() => { close(); setVerifying(p); }} />
                          <MenuItem icon={<Gift className="h-4 w-4" />} label="مكافأة أو تعديل" onClick={() => { close(); setBonusAmount(''); setBonusKind('BONUS'); setBonus(p); }} />
                        </>
                      )}
                    </RowMenu>
                  </Td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </TableShell>

      {editing && form && (
        <DrawerForm onSubmit={save}>
          <SideDrawer
            title={editing.name}
            subtitle={editing.publicId ?? undefined}
            icon={<UserCog className="h-6 w-6" />}
            maxWidth="max-w-md"
            onClose={() => setEditing(null)}
            footer={<DrawerFooter onCancel={() => setEditing(null)} submitLabel="حفظ" />}
          >
            <div className="grid grid-cols-2 gap-4">
              <SelectField label="النوع" value={form.type} options={Object.entries(PARTNER_TYPE_LABEL).map(([value, label]) => ({ value, label }))} onChange={(v) => setForm({ ...form, type: v as PartnerType })} />
              <SelectField
                label="الحالة"
                value={form.status}
                options={(['ACTIVE', 'SUSPENDED', 'TERMINATED'] as PartnerStatus[]).map((value) => ({ value, label: PARTNER_STATUS_LABEL[value] }))}
                onChange={(v) => setForm({ ...form, status: v as PartnerStatus })}
              />
              <FormField label="المحافظة" value={form.homeGovernorate} onChange={(v) => setForm({ ...form, homeGovernorate: v })} />
              <FormField label="منطقة العمل" value={form.workArea} onChange={(v) => setForm({ ...form, workArea: v })} />
              <SelectField label="طريقة الدفع" value={form.payoutMethod} options={PAYOUT_METHODS} onChange={(v) => setForm({ ...form, payoutMethod: v })} />
              <FormField label="حساب التحويل" value={form.payoutAccount} onChange={(v) => setForm({ ...form, payoutAccount: v })} />
              <FormField label="الراتب الشهري (د.ع)" type="number" placeholder="0" value={form.monthlySalary} onChange={(v) => setForm({ ...form, monthlySalary: v })} />
              <FormField label="أيام التجربة" type="number" placeholder="حسب السياسة" value={form.trialDays} onChange={(v) => setForm({ ...form, trialDays: v })} />
              <FormField label="بداية العقد" type="date" value={form.contractStart} onChange={(v) => setForm({ ...form, contractStart: v })} />
              <FormField label="نهاية العقد" type="date" value={form.contractEnd} onChange={(v) => setForm({ ...form, contractEnd: v })} />
            </div>
            <p className="mt-3 text-xs text-zinc-500">إنهاء العقد يدفع كامل الرصيد في كشف أخير حتى لو أقل من الحد الأدنى.</p>
            {formError && <div className="mt-4"><AlertMessage>{formError}</AlertMessage></div>}
          </SideDrawer>
        </DrawerForm>
      )}

      {verifying && (
        <ReasonForm
          title={verifying.identityVerifiedAt ? 'إلغاء التحقق من الهوية' : 'تحقق الهوية وحساب الدفع'}
          submitLabel={verifying.identityVerifiedAt ? 'إلغاء التحقق' : 'تم التحقق'}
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
    </div>
  );
};
