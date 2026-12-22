import { useCallback, useEffect, useState } from 'react';
import { ArrowLeftRight, CalendarPlus, ListChecks, RefreshCw, Store } from 'lucide-react';
import { AlertMessage, EmptyState, FormField, MenuItem, RowMenu, SelectField, SideDrawer, SwitchField, TableShell, TableSkeleton } from '@/components/dashboard';
import { errorMessage, money, partnersService, day, type Entry, type MerchantRow, type Partner } from '@/services/partnersService';
import { EntriesTable } from './EntriesTable';
import { HeadRow, Pill, ReasonForm, Td, Th } from './shared';
import { useCanManagePartners } from './useCanManagePartners';

const stateOf = (m: MerchantRow) =>
  m.fraudConfirmedAt
    ? { label: 'مرفوض', tone: 'red' as const }
    : m.firstPaidAt
      ? { label: 'دفع', tone: 'green' as const }
      : m.activatedAt
        ? { label: 'متجر فعّال', tone: 'blue' as const }
        : m.store
          ? { label: 'يجهّز متجره', tone: 'amber' as const }
          : { label: 'سجّل فقط', tone: 'grey' as const };

const sumOf = (m: MerchantRow) => Object.entries(m.commission).filter(([s]) => s !== 'REJECTED' && s !== 'REVERSED').reduce((n, [, v]) => n + (v ?? 0), 0);

/** Merchants each partner brought, where they stand, and the owner's corrections. */
export const MerchantsTab = ({ partners }: { partners: Partner[] }) => {
  const canManage = useCanManagePartners();
  const [partnerId, setPartnerId] = useState('');
  const [rows, setRows] = useState<MerchantRow[] | null>(null);
  const [error, setError] = useState('');
  const [viewing, setViewing] = useState<MerchantRow | null>(null);
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [action, setAction] = useState<{ kind: 'move' | 'extend' | 'exception'; m: MerchantRow } | null>(null);
  const [moveTo, setMoveTo] = useState('');
  const [until, setUntil] = useState('');
  const [exceptionOn, setExceptionOn] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await partnersService.merchants(partnerId || undefined);
      setRows(data);
    } catch (err) {
      setError(errorMessage(err, 'تعذر تحميل التجار'));
      setRows([]);
    }
  }, [partnerId]);
  useEffect(() => {
    // Fetch after paint (and again whenever the filter changes).
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const openEntries = async (m: MerchantRow) => {
    setViewing(m);
    setEntries(null);
    setEntries(await partnersService.entries({ merchantUserId: m.userId }).catch(() => []));
  };

  return (
    <div className="space-y-4">
      <div className="max-w-xs">
        <SelectField label="الشريك" value={partnerId} options={[{ value: '', label: 'الكل' }, ...partners.map((p) => ({ value: p.id, label: `${p.name} (${p.publicId ?? '—'})` }))]} onChange={setPartnerId} />
      </div>
      {error && <AlertMessage>{error}</AlertMessage>}
      <TableShell>
        {!rows ? (
          <TableSkeleton bare />
        ) : rows.length === 0 ? (
          <EmptyState kind="list" icon={Store} title="لا يوجد تجار بعد" />
        ) : (
          <table className="w-full min-w-[1000px] text-sm">
            <HeadRow>
              <Th>التاجر</Th>
              <Th>الشريك</Th>
              <Th>سجّل</Th>
              <Th>الحالة</Th>
              <Th>الباقة</Th>
              <Th>نهاية التجربة</Th>
              <Th>نهاية 90 يوم</Th>
              <Th>العمولة</Th>
              <Th />
            </HeadRow>
            <tbody className="divide-y divide-zinc-100">
              {rows.map((m) => {
                const st = stateOf(m);
                return (
                  <tr key={m.id} className="text-zinc-700 hover:bg-zinc-50/70">
                    <Td>
                      <button type="button" onClick={() => void openEntries(m)} className="text-right">
                        <span className="block font-semibold text-zinc-950 hover:underline">{m.store?.name || m.user.name || m.user.phone}</span>
                        <span className="block text-xs text-zinc-500">{m.policy}{m.activationException ? ' · استثناء تفعيل' : ''}</span>
                      </button>
                    </Td>
                    <Td>{m.owner.name}</Td>
                    <Td className="tabular-nums text-zinc-500">{day(m.registeredAt)}</Td>
                    <Td><Pill tone={st.tone}>{st.label}</Pill></Td>
                    <Td>{m.store?.subscription?.plan?.name ?? '—'}</Td>
                    <Td className="tabular-nums text-zinc-500">{day(m.trialEndsAt)}</Td>
                    <Td className="tabular-nums text-zinc-500">{day(m.eligibilityEndsAt)}</Td>
                    <Td className="font-medium tabular-nums">{sumOf(m) ? money(sumOf(m)) : '—'}</Td>
                    <Td>
                      <RowMenu label="خيارات">
                        {(close) => (
                          <>
                            <MenuItem icon={<ListChecks className="h-4 w-4" />} label="الحركات" onClick={() => { close(); void openEntries(m); }} />
                            {canManage && (
                            <>
                            <MenuItem icon={<ArrowLeftRight className="h-4 w-4" />} label="نقل لشريك آخر" onClick={() => { close(); setMoveTo(''); setAction({ kind: 'move', m }); }} />
                            <MenuItem icon={<CalendarPlus className="h-4 w-4" />} label="تمديد فترة 90 يوم" onClick={() => { close(); setUntil(''); setAction({ kind: 'extend', m }); }} />
                            <MenuItem icon={<Store className="h-4 w-4" />} label="استثناء التفعيل" onClick={() => { close(); setExceptionOn(!m.activationException); setAction({ kind: 'exception', m }); }} />
                            <MenuItem
                              icon={<RefreshCw className="h-4 w-4" />}
                              label="إعادة الحساب الآن"
                              onClick={async () => {
                                close();
                                await partnersService.reconcile(m.userId).catch((err) => setError(errorMessage(err, 'تعذر')));
                                await load();
                              }}
                            />
                            </>
                            )}
                          </>
                        )}
                      </RowMenu>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </TableShell>

      {viewing && (
        <SideDrawer title={viewing.store?.name || viewing.user.name || 'تاجر'} subtitle={`${viewing.owner.name} · ${viewing.policy}`} icon={<Store className="h-6 w-6" />} maxWidth="max-w-3xl" onClose={() => setViewing(null)}>
          {entries === null ? (
            <TableSkeleton rows={4} />
          ) : (
            <EntriesTable entries={entries} canDecide={canManage} onChanged={() => void openEntries(viewing)} />
          )}
        </SideDrawer>
      )}

      {action?.kind === 'move' && (
        <ReasonForm
          title="نقل التاجر لشريك آخر"
          submitLabel="نقل"
          onClose={() => setAction(null)}
          onSubmit={async (reason) => {
            await partnersService.moveMerchant(action.m.userId, moveTo, reason);
            await load();
          }}
        >
          <SelectField label="إلى" value={moveTo} required options={[{ value: '', label: 'اختر' }, ...partners.filter((p) => p.id !== action.m.owner.id && p.status !== 'PENDING').map((p) => ({ value: p.id, label: p.name }))]} onChange={setMoveTo} />
          <p className="text-xs text-zinc-500">الحركات المكتوبة سابقاً تبقى للشريك الأول.</p>
        </ReasonForm>
      )}
      {action?.kind === 'extend' && (
        <ReasonForm
          title="تمديد فترة 90 يوم"
          submitLabel="تمديد"
          onClose={() => setAction(null)}
          onSubmit={async (reason) => {
            await partnersService.extendWindow(action.m.userId, until, reason);
            await load();
          }}
        >
          <p className="text-sm text-zinc-600">تنتهي حالياً في {day(action.m.eligibilityEndsAt)}.</p>
          <FormField label="آخر يوم جديد" type="date" value={until} required onChange={setUntil} />
        </ReasonForm>
      )}
      {action?.kind === 'exception' && (
        <ReasonForm
          title="استثناء التفعيل"
          submitLabel="حفظ"
          onClose={() => setAction(null)}
          onSubmit={async (reason) => {
            await partnersService.activationException(action.m.userId, exceptionOn, reason);
            await load();
          }}
        >
          <SwitchField label="اعتبره فعّالاً بمنتجات أقل" checked={exceptionOn} onChange={setExceptionOn} />
        </ReasonForm>
      )}
    </div>
  );
};
