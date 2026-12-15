import { useCallback, useEffect, useState } from 'react';
import { AlertMessage, SelectField, TableShell, TableSkeleton } from '@/components/dashboard';
import { errorMessage, partnersService, STATUS_LABEL, type CommissionStatus, type Entry } from '@/services/partnersService';
import { EntriesTable } from './EntriesTable';
import { useCanManagePartners } from './useCanManagePartners';

/** Every ledger line, newest first; "under review" is the one to watch. */
export const EntriesTab = () => {
  const canManage = useCanManagePartners();
  const [status, setStatus] = useState<CommissionStatus | ''>('UNDER_REVIEW');
  const [rows, setRows] = useState<Entry[] | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try {
      const data = await partnersService.entries({ status: status || undefined });
      setRows(data);
    } catch (err) {
      setError(errorMessage(err, 'تعذر التحميل'));
      setRows([]);
    }
  }, [status]);
  useEffect(() => {
    // Fetch after paint (and again whenever the filter changes).
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);
  return (
    <div className="space-y-4">
      <div className="max-w-xs">
        <SelectField label="الحالة" value={status} options={[{ value: '', label: 'الكل' }, ...Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label }))]} onChange={(v) => setStatus(v as CommissionStatus | '')} />
      </div>
      {error && <AlertMessage>{error}</AlertMessage>}
      <TableShell>{rows ? <EntriesTable entries={rows} showPartner canDecide={canManage} onChanged={() => void load()} /> : <TableSkeleton bare />}</TableShell>
    </div>
  );
};
