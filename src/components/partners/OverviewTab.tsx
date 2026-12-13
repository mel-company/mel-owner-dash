import { useEffect, useState } from 'react';
import { AlertMessage } from '@/components/dashboard';
import { errorMessage, fmt, money, partnersService, thisMonth, type Overview } from '@/services/partnersService';
import { MonthPicker, SummaryStrip } from './shared';

/** This month at a glance: merchants brought in, and money by where it stands. */
export const OverviewTab = () => {
  const [month, setMonth] = useState(thisMonth);
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    partnersService.overview(month).then(setData).catch((err) => setError(errorMessage(err, 'تعذر التحميل')));
  }, [month]);

  const m = data?.money ?? {};
  return (
    <div className="space-y-4">
      <MonthPicker month={month} onChange={setMonth} />
      {error && <AlertMessage>{error}</AlertMessage>}
      {data && (
        <>
          <SummaryStrip
            items={[
              { label: 'شركاء فعّالون', value: fmt(data.partners) },
              { label: 'تجار سجّلوا', value: fmt(data.merchants.registered) },
              { label: 'متاجر فعّالة', value: fmt(data.merchants.activated) },
              { label: 'أول دفع', value: fmt(data.merchants.paid), tone: 'green' },
            ]}
          />
          <p className="pt-2 text-xs font-medium text-slate-500">العمولات كلها (كل الأشهر)</p>
          <SummaryStrip
            items={[
              { label: 'معلّقة', value: money(m.PENDING ?? 0) },
              { label: 'قيد المراجعة', value: money(m.UNDER_REVIEW ?? 0), tone: (m.UNDER_REVIEW ?? 0) > 0 ? 'amber' : undefined },
              { label: 'معتمدة', value: money(m.APPROVED ?? 0) },
              { label: 'في كشوف', value: money((m.AVAILABLE ?? 0) + (m.PROCESSING ?? 0)) },
              { label: 'مدفوعة', value: money(m.PAID ?? 0), tone: 'green' },
            ]}
          />
          <SummaryStrip
            items={[
              { label: 'تنبيهات مفتوحة', value: fmt(data.openAlerts), tone: data.openAlerts ? 'red' : undefined },
              { label: 'كشوف تنتظر إجراء', value: fmt(data.statementsToHandle), tone: data.statementsToHandle ? 'amber' : undefined },
            ]}
          />
        </>
      )}
    </div>
  );
};
