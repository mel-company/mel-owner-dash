import { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { AlertMessage, FormField, PrimaryActionButton, Segmented, SelectField, SwitchField, SectionSkeleton } from '@/components/dashboard';
import { day, errorMessage, partnersService, type Policy, type PolicyValues } from '@/services/partnersService';
import { ReasonForm } from './shared';

type Section = { title: string; fields: { key: string; label: string }[] };

const SECTIONS: Section[] = [
  {
    title: 'العمولات',
    fields: [
      { key: 'signupPercent', label: 'التسجيل % (من سعر الشهر)' },
      { key: 'monthlyPercent', label: 'أول اشتراك شهري %' },
      { key: 'quarterlyPercent', label: 'أول اشتراك 3 أشهر %' },
      { key: 'yearlyPercent', label: 'أول اشتراك سنوي %' },
      { key: 'unpaidSignupAmount', label: 'تسجيل بلا دفع (د.ع)' },
      { key: 'eligibilityDays', label: 'فترة الاستحقاق (يوم)' },
    ],
  },
  {
    title: 'التجربة والدفع',
    fields: [
      { key: 'trialDays', label: 'أيام التجربة' },
      { key: 'trialExtensionLimit', label: 'عدد تمديدات التجربة' },
      { key: 'payoutMinimum', label: 'الحد الأدنى للدفع (د.ع)' },
    ],
  },
  {
    title: 'التنبيهات',
    fields: [
      { key: 'fraud.dailySignups', label: 'تسجيلات اليوم قبل التنبيه' },
      { key: 'fraud.sharedDeviceDays', label: 'نفس الجهاز خلال (يوم)' },
      { key: 'fraud.refundsIn30Days', label: 'استردادات خلال 30 يوم' },
      { key: 'fraud.largeStatement', label: 'كشف كبير فوق (د.ع)' },
    ],
  },
];

const SWITCHES: { key: keyof PolicyValues['activation']; label: string }[] = [
  { key: 'requireStoreName', label: 'اسم المتجر' },
  // No logo rule (Ali, 2026-12-16): management's text asks for 3 products only.
  { key: 'requireDelivery', label: 'التوصيل' },
  { key: 'requirePublished', label: 'المتجر منشور' },
];

type Dict = Record<string, unknown>;
const get = (v: PolicyValues, key: string): number => key.split('.').reduce<unknown>((o, k) => (o as Dict)?.[k], v) as number;
const set = (v: PolicyValues, key: string, value: number): PolicyValues => {
  const [a, b] = key.split('.');
  return b ? { ...v, [a]: { ...((v as unknown as Dict)[a] as Dict), [b]: value } } : { ...v, [a]: value };
};

/**
 * The commission policy. Saving makes a new version from now on; merchants
 * already signed up keep the version they joined under.
 */
export const PolicyTab = ({ canEdit }: { canEdit: boolean }) => {
  const [policies, setPolicies] = useState<Policy[] | null>(null);
  const [values, setValues] = useState<PolicyValues | null>(null);
  const [holidays, setHolidays] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [selected, setSelected] = useState('');
  const [adding, setAdding] = useState(false);
  const [copyFrom, setCopyFrom] = useState('');

  const pick = (list: Policy[], id: string) => {
    const p = list.find((x) => x.id === id) ?? list.find((x) => x.code === 'STANDARD');
    setSelected(p?.id ?? '');
    setValues(p?.current?.values ?? null);
    setHolidays(p?.current?.values.holidays.join('\n') ?? '');
  };

  const load = useCallback(async (keep?: string) => {
    try {
      const list = await partnersService.policies();
      setPolicies(list);
      pick(list, keep ?? '');
    } catch (err) {
      setError(errorMessage(err, 'تعذر التحميل'));
    }
  }, []);
  useEffect(() => {
    // Fetch after paint (and again whenever the filter changes).
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const std = policies?.find((p) => p.id === selected);
  if (!values || !std || !policies) return error ? <AlertMessage>{error}</AlertMessage> : <SectionSkeleton panels={2} rows={3} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          value={selected}
          onChange={(id) => pick(policies, id)}
          options={policies.map((p) => ({ key: p.id, label: p.name }))}
        />
        {canEdit && (
          <PrimaryActionButton onClick={() => { setCopyFrom(std.id); setAdding(true); }}>
            <Plus className="size-4" />
            سياسة جديدة
          </PrimaryActionButton>
        )}
      </div>
      <p className="text-sm text-zinc-600">
        النسخة {std.current?.version} منذ {day(std.current?.effectiveFrom)}. الحفظ ينشئ نسخة جديدة من الآن، والتجار المسجلون سابقاً يبقون على نسختهم.
        اختر سياسة كل شريك من تبويب «الشركاء».
      </p>
      {values.legacy ? (
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 text-sm text-zinc-600">
          السياسة القديمة للمندوبين قبل نظام الشركاء: {values.signupPercent}% من سعر الباقة عند فتح المتجر + {values.legacySubscriptionPercent}% من أول اشتراك. لا تُعدّل؛ للشروط الجديدة أنشئ سياسة جديدة.
        </div>
      ) : (
      <>
      {SECTIONS.map((section) => (
        <div key={section.title} className="rounded-2xl border border-zinc-200 bg-white p-5">
          <p className="mb-4 text-sm font-semibold text-zinc-900">{section.title}</p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {section.fields.map((f) => (
              <FormField key={f.key} label={f.label} type="number" value={String(get(values, f.key))} onChange={(v) => setValues(set(values, f.key, Number(v)))} />
            ))}
          </div>
        </div>
      ))}
      <div className="rounded-2xl border border-zinc-200 bg-white p-5">
        <p className="mb-4 text-sm font-semibold text-zinc-900">شروط تفعيل المتجر</p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <FormField label="عدد المنتجات الحقيقية" type="number" value={String(values.activation.minProducts)} onChange={(v) => setValues({ ...values, activation: { ...values.activation, minProducts: Number(v) } })} />
          {SWITCHES.map((s) => (
            <SwitchField key={s.key} label={s.label} checked={values.activation[s.key] as boolean} onChange={(on) => setValues({ ...values, activation: { ...values.activation, [s.key]: on } })} />
          ))}
        </div>
        <p className="mt-3 text-xs text-zinc-500">المنتج الحقيقي: له اسم وصورة وسعر أكبر من صفر.</p>
      </div>
      <div className="rounded-2xl border border-zinc-200 bg-white p-5">
        <p className="mb-2 text-sm font-semibold text-zinc-900">العطل الرسمية</p>
        <p className="mb-3 text-xs text-zinc-500">تاريخ في كل سطر (2027-01-06). إذا صادف يوم الدفع عطلة أو جمعة يُدفع في يوم العمل التالي.</p>
        <textarea
          dir="ltr"
          rows={4}
          value={holidays}
          onChange={(e) => setHolidays(e.target.value)}
          className="w-full rounded-2xl border border-zinc-200 p-3 text-sm font-semibold outline-none focus:border-zinc-300"
        />
      </div>
      </>
      )}
      {error && <AlertMessage>{error}</AlertMessage>}
      {canEdit && !values.legacy && <PrimaryActionButton onClick={() => setSaving(true)}>حفظ كنسخة جديدة</PrimaryActionButton>}

      {adding && (
        <ReasonForm
          title="سياسة جديدة"
          submitLabel="إنشاء"
          reasonLabel="الاسم (مثلاً: فريق المبيعات)"
          onClose={() => setAdding(false)}
          onSubmit={async (name) => {
            const created = await partnersService.createPolicy(name, copyFrom || undefined);
            await load(created.id);
          }}
        >
          <SelectField
            label="نسخ القيم من"
            value={copyFrom}
            options={policies.map((p) => ({ value: p.id, label: p.name }))}
            onChange={setCopyFrom}
          />
          <p className="text-xs text-zinc-500">بعد الإنشاء عدّل نسبها هنا، ثم اخترها للشركاء من تبويب «الشركاء».</p>
        </ReasonForm>
      )}

      {saving && (
        <ReasonForm
          title="حفظ نسخة جديدة من السياسة"
          submitLabel="حفظ"
          onClose={() => setSaving(false)}
          onSubmit={async (reason) => {
            const list = holidays.split(/\s+/).map((h) => h.trim()).filter(Boolean);
            await partnersService.savePolicy(std.id, { ...values, holidays: list }, reason);
            await load(std.id);
          }}
        />
      )}
    </div>
  );
};
