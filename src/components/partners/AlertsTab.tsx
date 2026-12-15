import { BellOff } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { AlertMessage, EmptyState, TableShell, TableSkeleton } from '@/components/dashboard';
import { ALERT_LABEL, day, errorMessage, partnersService, type Alert } from '@/services/partnersService';
import { HeadRow, Pill, ReasonForm, Td, Th } from './shared';
import { useCanManagePartners } from './useCanManagePartners';

/**
 * Signals only. An open alert on a merchant holds that merchant's money in
 * review; clearing lets it go on, confirming rejects it and takes back what
 * was paid. Nothing is rejected automatically.
 */
export const AlertsTab = ({ onChanged }: { onChanged: () => void }) => {
  const canManage = useCanManagePartners();
  const [rows, setRows] = useState<Alert[] | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [error, setError] = useState('');
  const [deciding, setDeciding] = useState<{ alert: Alert; confirm: boolean } | null>(null);
  const load = useCallback(async () => {
    try {
      const data = await partnersService.alerts(showAll ? undefined : 'OPEN');
      setRows(data);
    } catch (err) {
      setError(errorMessage(err, 'تعذر التحميل'));
      setRows([]);
    }
  }, [showAll]);
  useEffect(() => {
    // Fetch after paint (and again whenever the filter changes).
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  return (
    <div className="space-y-4">
      <label className="inline-flex items-center gap-2 text-sm font-medium text-zinc-600">
        <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} /> عرض المغلقة أيضاً
      </label>
      {error && <AlertMessage>{error}</AlertMessage>}
      <TableShell>
        {!rows ? (
          <TableSkeleton bare />
        ) : rows.length === 0 ? (
          <EmptyState kind="clear" icon={BellOff} title="لا توجد تنبيهات" />
        ) : (
          <table className="w-full min-w-[860px] text-sm">
            <HeadRow>
              <Th>التاريخ</Th>
              <Th>الشريك</Th>
              <Th>التنبيه</Th>
              <Th>يحجز المال</Th>
              <Th>اعتراض الشريك</Th>
              <Th>الحالة</Th>
              <Th />
            </HeadRow>
            <tbody className="divide-y divide-zinc-100">
              {rows.map((a) => (
                <tr key={a.id} className="text-zinc-700">
                  <Td className="tabular-nums text-zinc-500">{day(a.createdAt)}</Td>
                  <Td>{a.partner.name}</Td>
                  <Td className="font-medium">{ALERT_LABEL[a.rule] ?? a.rule}</Td>
                  <Td>{a.merchantUserId ? 'نعم (هذا التاجر)' : 'لا (للعلم)'}</Td>
                  <Td className="max-w-[220px] truncate text-xs text-zinc-500">{a.objection ?? '—'}</Td>
                  <Td>
                    <Pill tone={a.status === 'OPEN' ? 'amber' : a.status === 'CONFIRMED' ? 'red' : 'green'}>
                      {a.status === 'OPEN' ? 'مفتوح' : a.status === 'CONFIRMED' ? 'احتيال مؤكد' : 'سليم'}
                    </Pill>
                  </Td>
                  <Td>
                    {canManage && a.status === 'OPEN' && (
                      <div className="flex gap-2">
                        <button type="button" onClick={() => setDeciding({ alert: a, confirm: false })} className="rounded-xl border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50">
                          سليم
                        </button>
                        {a.merchantUserId && (
                          <button type="button" onClick={() => setDeciding({ alert: a, confirm: true })} className="rounded-xl border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50">
                            احتيال
                          </button>
                        )}
                      </div>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </TableShell>
      {deciding && (
        <ReasonForm
          title={deciding.confirm ? 'تأكيد الاحتيال' : 'إغلاق التنبيه: سليم'}
          submitLabel={deciding.confirm ? 'تأكيد' : 'إغلاق'}
          onClose={() => setDeciding(null)}
          onSubmit={async (reason) => {
            if (deciding.confirm) await partnersService.confirmAlert(deciding.alert.id, reason);
            else await partnersService.clearAlert(deciding.alert.id, reason);
            await load();
            onChanged();
          }}
        >
          {deciding.confirm && <p className="text-sm text-rose-700">تُرفض عمولات هذا التاجر غير المدفوعة، ويُخصم ما دُفع منها من الكشف القادم.</p>}
        </ReasonForm>
      )}
    </div>
  );
};
