import { useState, type FormEvent, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, MessageSquareText } from 'lucide-react';
import { AlertMessage, DrawerFooter, DrawerForm, FormField, SideDrawer } from '@/components/dashboard';
import { cn } from '@/lib/utils';
import { errorMessage, monthLabel, shiftMonth, thisMonth } from '@/services/partnersService';

export type Tone = 'green' | 'amber' | 'red' | 'grey' | 'blue';

const TONES: Record<Tone, string> = {
  green: 'bg-emerald-50 text-emerald-700',
  amber: 'bg-amber-50 text-amber-700',
  red: 'bg-rose-50 text-rose-700',
  grey: 'bg-slate-100 text-slate-600',
  blue: 'bg-sky-50 text-sky-700',
};

export const Pill = ({ tone, children }: { tone: Tone; children: ReactNode }) => (
  <span className={cn('inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold', TONES[tone])}>{children}</span>
);

export const Th = ({ children }: { children?: ReactNode }) => <th className="whitespace-nowrap px-4 py-3 text-right">{children}</th>;
export const Td = ({ children, className }: { children?: ReactNode; className?: string }) => (
  <td className={cn('whitespace-nowrap px-4 py-2.5', className)}>{children}</td>
);
export const HeadRow = ({ children }: { children: ReactNode }) => (
  <thead>
    <tr className="border-b border-slate-100 bg-slate-50/60 text-xs text-slate-600">{children}</tr>
  </thead>
);

export const MonthPicker = ({ month, onChange }: { month: string; onChange: (m: string) => void }) => (
  <div className="inline-flex items-center gap-1 rounded-2xl border border-slate-200 bg-white p-1">
    <button type="button" aria-label="الشهر السابق" onClick={() => onChange(shiftMonth(month, -1))} className="rounded-xl p-2 text-slate-500 hover:bg-slate-50">
      <ChevronRight className="h-4 w-4" />
    </button>
    <span className="min-w-[130px] text-center text-sm font-black text-slate-800">{monthLabel(month)}</span>
    <button
      type="button"
      aria-label="الشهر التالي"
      disabled={month >= thisMonth()}
      onClick={() => onChange(shiftMonth(month, 1))}
      className="rounded-xl p-2 text-slate-500 hover:bg-slate-50 disabled:opacity-30"
    >
      <ChevronLeft className="h-4 w-4" />
    </button>
  </div>
);

export const Tabs = <K extends string>({ tabs, value, onChange }: { tabs: readonly { key: K; label: string; badge?: number }[]; value: K; onChange: (k: K) => void }) => (
  <div className="flex w-full gap-1 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-1 sm:w-fit" role="tablist">
    {tabs.map((t) => (
      <button
        key={t.key}
        type="button"
        role="tab"
        aria-selected={value === t.key}
        onClick={() => onChange(t.key)}
        className={cn(
          'inline-flex h-9 shrink-0 items-center gap-2 rounded-xl px-4 text-sm font-black transition',
          value === t.key ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800',
        )}
      >
        {t.label}
        {!!t.badge && <span className="rounded-full bg-rose-500 px-1.5 text-[11px] leading-5 text-white">{t.badge}</span>}
      </button>
    ))}
  </div>
);

/** A short side form that always asks why (kept in the audit log). */
export const ReasonForm = ({
  title,
  submitLabel,
  children,
  onClose,
  onSubmit,
  reasonLabel = 'السبب',
}: {
  title: string;
  submitLabel: string;
  children?: ReactNode;
  onClose: () => void;
  onSubmit: (reason: string) => Promise<void>;
  reasonLabel?: string;
}) => {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!reason.trim()) {
      setError('اكتب السبب');
      return;
    }
    try {
      await onSubmit(reason.trim());
      onClose();
    } catch (err) {
      setError(errorMessage(err, 'تعذر الحفظ'));
    }
  };
  return (
    <DrawerForm onSubmit={submit}>
      <SideDrawer
        title={title}
        icon={<MessageSquareText className="h-6 w-6" />}
        maxWidth="max-w-md"
        onClose={onClose}
        footer={<DrawerFooter onCancel={onClose} submitLabel={submitLabel} />}
      >
        <div className="grid grid-cols-1 gap-5">
          {children}
          <FormField label={reasonLabel} value={reason} required onChange={setReason} />
          {error && <AlertMessage>{error}</AlertMessage>}
        </div>
      </SideDrawer>
    </DrawerForm>
  );
};

export const SummaryStrip = ({ items }: { items: { label: string; value: string; tone?: 'green' | 'amber' | 'red' }[] }) => (
  <div className="flex flex-wrap divide-x divide-x-reverse divide-slate-100 rounded-2xl border border-slate-200 bg-white">
    {items.map((item) => (
      <div key={item.label} className="min-w-[120px] flex-1 px-5 py-3">
        <p className="text-xs font-bold text-slate-500">{item.label}</p>
        <p
          className={cn(
            'mt-0.5 text-lg font-black tabular-nums',
            item.tone === 'green' ? 'text-emerald-600' : item.tone === 'amber' ? 'text-amber-600' : item.tone === 'red' ? 'text-rose-600' : 'text-slate-900',
          )}
        >
          {item.value}
        </p>
      </div>
    ))}
  </div>
);
