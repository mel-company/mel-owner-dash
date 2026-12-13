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
  <span className={cn('inline-flex shrink-0 items-center whitespace-nowrap h-5 rounded px-1.5 text-[11px] leading-5 font-medium', TONES[tone])}>{children}</span>
);

export const Th = ({ children }: { children?: ReactNode }) => <th className="whitespace-nowrap px-3 py-1.5 text-right">{children}</th>;
export const Td = ({ children, className }: { children?: ReactNode; className?: string }) => (
  <td className={cn('whitespace-nowrap px-3 py-1.5', className)}>{children}</td>
);
export const HeadRow = ({ children }: { children: ReactNode }) => (
  <thead>
    <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">{children}</tr>
  </thead>
);

export const MonthPicker = ({ month, onChange }: { month: string; onChange: (m: string) => void }) => (
  <div className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white p-0.5">
    <button type="button" aria-label="الشهر السابق" onClick={() => onChange(shiftMonth(month, -1))} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100">
      <ChevronRight className="h-4 w-4" />
    </button>
    <span className="min-w-[120px] text-center text-[13px] font-medium text-slate-800">{monthLabel(month)}</span>
    <button
      type="button"
      aria-label="الشهر التالي"
      disabled={month >= thisMonth()}
      onClick={() => onChange(shiftMonth(month, 1))}
      className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
    >
      <ChevronLeft className="h-4 w-4" />
    </button>
  </div>
);

export const Tabs = <K extends string>({ tabs, value, onChange }: { tabs: readonly { key: K; label: string; badge?: number }[]; value: K; onChange: (k: K) => void }) => (
  <div className="flex w-full gap-0.5 overflow-x-auto rounded-lg border border-slate-200 bg-white p-0.5 sm:w-fit" role="tablist">
    {tabs.map((t) => (
      <button
        key={t.key}
        type="button"
        role="tab"
        aria-selected={value === t.key}
        onClick={() => onChange(t.key)}
        className={cn(
          'inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-[12.5px] font-medium transition',
          value === t.key ? 'bg-slate-100 text-slate-900' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800',
        )}
      >
        {t.label}
        {!!t.badge && <span className="rounded-full bg-red-500 px-1.5 text-[10px] leading-4 text-white">{t.badge}</span>}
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
        <div className="grid grid-cols-1 gap-3">
          {children}
          <FormField label={reasonLabel} value={reason} required onChange={setReason} />
          {error && <AlertMessage>{error}</AlertMessage>}
        </div>
      </SideDrawer>
    </DrawerForm>
  );
};

export const SummaryStrip = ({ items }: { items: { label: string; value: string; tone?: 'green' | 'amber' | 'red' }[] }) => (
  // Five fixed columns on a desktop, so strips stacked on one page line up
  // cell for cell whatever their item count.
  <div className="grid grid-cols-2 overflow-hidden rounded-lg border border-slate-200 bg-white md:grid-cols-5">
    {items.map((item) => (
      <div key={item.label} className="border-slate-100 px-3 py-2 max-md:border-b max-md:odd:border-l md:border-l md:last:border-l-0">
        <p className="text-[11.5px] text-slate-500">{item.label}</p>
        <p
          className={cn(
            'mt-0.5 text-[17px] leading-6 font-semibold tabular-nums',
            item.tone === 'green' ? 'text-emerald-600' : item.tone === 'amber' ? 'text-amber-600' : item.tone === 'red' ? 'text-red-600' : 'text-slate-900',
          )}
        >
          {item.value}
        </p>
      </div>
    ))}
  </div>
);
