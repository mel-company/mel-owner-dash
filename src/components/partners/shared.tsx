import { useState, type FormEvent, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, MessageSquareText } from 'lucide-react';
import { AlertMessage, DrawerFooter, DrawerForm, FormField, Segmented, SideDrawer } from '@/components/dashboard';
import { cn } from '@/lib/utils';
import { errorMessage, monthLabel, shiftMonth, thisMonth } from '@/services/partnersService';

export type Tone = 'green' | 'amber' | 'red' | 'grey' | 'blue';

const DOTS: Record<Tone, string> = {
  green: 'bg-emerald-500',
  amber: 'bg-amber-500',
  red: 'bg-red-500',
  grey: 'bg-zinc-300',
  blue: 'bg-brand-500',
};

/** Status as a small dot plus a word (Warid ops style), never a coloured fill. */
export const Pill = ({ tone, children }: { tone: Tone; children: ReactNode }) => (
  <span className="inline-flex h-5 shrink-0 items-center gap-1.5 whitespace-nowrap text-xs font-medium text-zinc-600">
    <span aria-hidden className={cn('size-1.5 shrink-0 rounded-full', DOTS[tone])} />
    {children}
  </span>
);

export const Th = ({ children }: { children?: ReactNode }) => <th className="whitespace-nowrap px-3 py-1.5 text-right">{children}</th>;
export const Td = ({ children, className }: { children?: ReactNode; className?: string }) => (
  <td className={cn('whitespace-nowrap px-3 py-1.5', className)}>{children}</td>
);
export const HeadRow = ({ children }: { children: ReactNode }) => (
  <thead>
    <tr className="border-b border-zinc-100 text-[11px] uppercase tracking-wide text-zinc-400">{children}</tr>
  </thead>
);

export const MonthPicker = ({ month, onChange }: { month: string; onChange: (m: string) => void }) => (
  <div className="inline-flex items-center gap-0.5 rounded-xl border border-zinc-200 bg-white p-0.5">
    <button type="button" aria-label="الشهر السابق" onClick={() => onChange(shiftMonth(month, -1))} className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100">
      <ChevronRight className="h-4 w-4" />
    </button>
    <span className="min-w-[120px] text-center text-[13px] font-medium text-zinc-800">{monthLabel(month)}</span>
    <button
      type="button"
      aria-label="الشهر التالي"
      disabled={month >= thisMonth()}
      onClick={() => onChange(shiftMonth(month, 1))}
      className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 disabled:opacity-30"
    >
      <ChevronLeft className="h-4 w-4" />
    </button>
  </div>
);

export const Tabs = <K extends string>({ tabs, value, onChange }: { tabs: readonly { key: K; label: string; badge?: number }[]; value: K; onChange: (k: K) => void }) => (
  <Segmented options={tabs} value={value} onChange={onChange} className="w-full sm:w-fit" />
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

export const SummaryStrip = ({ items }: { items: { label: string; value: string; tone?: 'green' | 'amber' | 'red'; /** The period the figure covers. */ sub?: string }[] }) => (
  // Five fixed columns on a desktop, so strips stacked on one page line up
  // cell for cell whatever their item count.
  <div className="grid grid-cols-2 overflow-hidden rounded-2xl border border-zinc-200/80 bg-white md:grid-cols-5">
    {items.map((item) => (
      <div key={item.label} className="border-zinc-100 px-5 py-4 max-md:border-b max-md:odd:border-l md:border-l md:last:border-l-0">
        <p className="text-xs text-zinc-500">{item.label}</p>
        <p
          className={cn(
            'mt-1 text-2xl font-semibold tracking-tight tabular-nums',
            'text-ink',
          )}
        >
          {item.value}
        </p>
        {item.sub && <p className="mt-0.5 text-[11px] text-zinc-400">{item.sub}</p>}
      </div>
    ))}
  </div>
);
