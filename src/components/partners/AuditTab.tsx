import { useEffect, useState } from 'react';
import { AlertMessage, PrimaryActionButton, TableShell, TableSkeleton } from '@/components/dashboard';
import { day, errorMessage, partnersService, type AuditRow } from '@/services/partnersService';
import { HeadRow, Td, Th } from './shared';
import { useCanManagePartners } from './useCanManagePartners';

const ACTION_LABEL: Record<string, string> = {
  POLICY_VERSION: 'نسخة سياسة',
  CLOSE_MONTH: 'إغلاق شهر',
  APPROVE_STATEMENT: 'اعتماد كشف',
  PAY_STATEMENT: 'دفع كشف',
  FAIL_STATEMENT: 'فشل تحويل',
  UPDATE_PARTNER: 'تعديل شريك',
  VERIFY_IDENTITY: 'تحقق هوية',
  UNVERIFY_IDENTITY: 'إلغاء تحقق',
  ENTRY_APPROVED: 'اعتماد حركة',
  ENTRY_REJECTED: 'رفض حركة',
  ADJUST: 'مكافأة/تعديل',
  MOVE: 'نقل تاجر',
  EXTEND_WINDOW: 'تمديد 90 يوم',
  ACTIVATION_EXCEPTION: 'استثناء تفعيل',
  ALERT_CLEARED: 'تنبيه سليم',
  ALERT_CONFIRMED: 'احتيال مؤكد',
  LEGACY_IMPORT: 'نقل البيانات القديمة',
};

/** Every admin action on partner money (insert-only), and the one-time move of the old sales team data. */
export const AuditTab = () => {
  const canManage = useCanManagePartners();
  const [rows, setRows] = useState<AuditRow[] | null>(null);
  const [report, setReport] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState('');
  const load = () => partnersService.audit().then(setRows).catch((err) => setError(errorMessage(err, 'تعذر التحميل')));
  useEffect(() => {
    void load();
  }, []);

  const legacy = async (dryRun: boolean) => {
    setError('');
    try {
      setReport(await partnersService.legacyImport(dryRun));
      if (!dryRun) await load();
    } catch (err) {
      setError(errorMessage(err, 'تعذر النقل'));
    }
  };

  return (
    <div className="space-y-4">
      {canManage && (
      <div className="rounded-2xl border border-zinc-200 bg-white p-5">
        <p className="text-sm font-semibold text-zinc-900">نقل بيانات فريق المبيعات القديمة</p>
        <p className="mt-1 text-xs text-zinc-500">مرة واحدة: الحسابات القديمة تبقى على نظام 5% + 15%، ورواتب الأشهر المدفوعة تصبح كشوفاً مدفوعة. التجربة لا تحفظ شيئاً، والتشغيل مرة ثانية لا يكرر.</p>
        <div className="mt-3 flex gap-2">
          <button type="button" onClick={() => void legacy(true)} className="h-10 rounded-2xl border border-zinc-200 px-4 text-sm font-medium text-zinc-700 hover:bg-zinc-50">
            تجربة
          </button>
          {report && (report as { dryRun?: boolean }).dryRun && <PrimaryActionButton onClick={() => void legacy(false)}>نقل فعلي</PrimaryActionButton>}
        </div>
        {report && <pre dir="ltr" className="mt-3 max-h-64 overflow-auto rounded-xl bg-zinc-50 p-3 text-xs text-zinc-700">{JSON.stringify(report, null, 2)}</pre>}
      </div>
      )}
      {error && <AlertMessage>{error}</AlertMessage>}
      <TableShell>
        {!rows ? (
          <TableSkeleton bare />
        ) : (
          <table className="w-full min-w-[720px] text-sm">
            <HeadRow>
              <Th>التاريخ</Th>
              <Th>من</Th>
              <Th>الإجراء</Th>
              <Th>السبب</Th>
            </HeadRow>
            <tbody className="divide-y divide-zinc-100">
              {rows.map((r) => (
                <tr key={r.id} className="text-zinc-700">
                  <Td className="tabular-nums text-zinc-500">{day(r.createdAt)}</Td>
                  <Td>{r.adminName ?? (r.adminId ? r.adminId.slice(0, 8) : 'النظام')}</Td>
                  <Td className="font-medium">{ACTION_LABEL[r.action] ?? r.action}</Td>
                  <Td className="max-w-[360px] truncate text-xs text-zinc-500">{r.reason ?? ''}</Td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </TableShell>
    </div>
  );
};
