import { useState } from 'react';
import { Check, X, ReceiptText } from 'lucide-react';
import { EmptyState } from '@/components/dashboard';
import { KIND_LABEL, money, partnersService, STATUS_LABEL, day, type CommissionStatus, type Entry } from '@/services/partnersService';
import { HeadRow, Pill, ReasonForm, Td, Th, type Tone } from './shared';

const statusTone = (s: CommissionStatus): Tone =>
  s === 'PAID' ? 'green' : s === 'APPROVED' || s === 'AVAILABLE' || s === 'PROCESSING' ? 'blue' : s === 'UNDER_REVIEW' ? 'amber' : s === 'REJECTED' || s === 'REVERSED' ? 'red' : 'grey';

const OPEN: CommissionStatus[] = ['PENDING', 'UNDER_REVIEW', 'APPROVED'];

/** Ledger lines, with the owner's approve / reject on open ones. */
export const EntriesTable = ({ entries, showPartner, canDecide, onChanged }: { entries: Entry[]; showPartner?: boolean; canDecide: boolean; onChanged: () => void }) => {
  const [deciding, setDeciding] = useState<{ entry: Entry; decision: 'APPROVED' | 'REJECTED' } | null>(null);
  if (!entries.length) return <EmptyState kind="ledger" icon={ReceiptText} title="لا توجد حركات" />;
  return (
    <>
      <table className="w-full min-w-[720px] text-sm">
        <HeadRow>
          <Th>التاريخ</Th>
          {showPartner && <Th>الشريك</Th>}
          <Th>النوع</Th>
          <Th>المبلغ</Th>
          <Th>الحالة</Th>
          <Th>ملاحظة</Th>
          {canDecide && <Th />}
        </HeadRow>
        <tbody className="divide-y divide-zinc-100">
          {entries.map((e) => (
            <tr key={e.id} className="text-zinc-700">
              <Td className="tabular-nums text-zinc-500">{day(e.effectiveAt)}</Td>
              {showPartner && <Td>{e.partner?.name}</Td>}
              <Td>{KIND_LABEL[e.kind]}</Td>
              <Td className={e.amount < 0 ? 'font-medium tabular-nums text-rose-600' : 'font-medium tabular-nums'}>{money(e.amount)}</Td>
              <Td><Pill tone={statusTone(e.status)}>{STATUS_LABEL[e.status]}</Pill></Td>
              <Td className="max-w-[240px] truncate text-xs text-zinc-500">{e.note ?? (e.snapshot?.reason as string) ?? (e.snapshot?.planName as string) ?? ''}</Td>
              {canDecide && (
                <Td>
                  {OPEN.includes(e.status) && !e.statementId && (
                    <div className="flex gap-1">
                      {e.status !== 'APPROVED' && (
                        <button type="button" aria-label="اعتماد" onClick={() => setDeciding({ entry: e, decision: 'APPROVED' })} className="rounded-lg p-1.5 text-emerald-600 hover:bg-emerald-50">
                          <Check className="h-4 w-4" />
                        </button>
                      )}
                      <button type="button" aria-label="رفض" onClick={() => setDeciding({ entry: e, decision: 'REJECTED' })} className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50">
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </Td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {deciding && (
        <ReasonForm
          title={deciding.decision === 'APPROVED' ? 'اعتماد الحركة' : 'رفض الحركة'}
          submitLabel={deciding.decision === 'APPROVED' ? 'اعتماد' : 'رفض'}
          onClose={() => setDeciding(null)}
          onSubmit={async (reason) => {
            await partnersService.decideEntry(deciding.entry.id, deciding.decision, reason);
            onChanged();
          }}
        >
          <p className="text-sm text-zinc-600">
            {KIND_LABEL[deciding.entry.kind]} · {money(deciding.entry.amount)}. قرارك يتقدّم على القواعد التلقائية.
          </p>
        </ReasonForm>
      )}
    </>
  );
};
