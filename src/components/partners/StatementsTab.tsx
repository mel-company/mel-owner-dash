import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { BadgeCheck, CircleX, FileText, Paperclip, Receipt, Wallet } from 'lucide-react';
import { AlertMessage, DrawerFooter, DrawerForm, EmptyState, FormField, MenuItem, PrimaryActionButton, RowMenu, SelectField, SideDrawer, TableShell } from '@/components/dashboard';
import { useAuth } from '@/contexts/AuthContext';
import {
  errorMessage,
  money,
  monthLabel,
  partnersService,
  shiftMonth,
  STATEMENT_LABEL,
  thisMonth,
  type Statement,
  type StatementStatus,
} from '@/services/partnersService';
import { HeadRow, MonthPicker, Pill, ReasonForm, SummaryStrip, Td, Th, type Tone } from './shared';

const tone = (s: StatementStatus): Tone => (s === 'PAID' ? 'green' : s === 'APPROVED' ? 'blue' : s === 'FAILED' ? 'red' : s === 'DRAFT' ? 'amber' : 'grey');
const RECEIPT_ACCEPT = 'image/jpeg,image/png,image/webp,application/pdf';
const METHODS = [
  { value: 'ZAIN_CASH', label: 'زين كاش' },
  { value: 'QI_CARD', label: 'كي كارد' },
  { value: 'BANK', label: 'تحويل بنكي' },
  { value: 'CASH', label: 'نقداً' },
  { value: 'OTHER', label: 'أخرى' },
];

const LINES: { key: keyof Statement; label: string }[] = [
  { key: 'carriedIn', label: 'مرحّل من الشهر السابق' },
  { key: 'salary', label: 'الراتب' },
  { key: 'signup', label: 'عمولات التسجيل' },
  { key: 'subscription', label: 'عمولات أول اشتراك' },
  { key: 'adjustmentsUp', label: 'تسويات +' },
  { key: 'adjustmentsDown', label: 'تسويات −' },
  { key: 'refunds', label: 'استردادات' },
  { key: 'bonuses', label: 'مكافآت' },
  { key: 'adminAdjustments', label: 'تعديلات إدارية' },
];

/**
 * Month-end statements: the owner approves, an accountant (not the same
 * person) records the transfer with its reference and receipt.
 */
export const StatementsTab = () => {
  const { user } = useAuth();
  const isOwner = user?.role === 'owner';
  const canPay = user?.role === 'accountant' || isOwner;
  // Statements are for a closed month: default to last month.
  const [month, setMonth] = useState(() => shiftMonth(thisMonth(), -1));
  const [rows, setRows] = useState<Statement[] | null>(null);
  const [error, setError] = useState('');
  const [detail, setDetail] = useState<Statement | null>(null);
  const [paying, setPaying] = useState<Statement | null>(null);
  const [method, setMethod] = useState('ZAIN_CASH');
  const [reference, setReference] = useState('');
  const [receipt, setReceipt] = useState<File | null>(null);
  const [payError, setPayError] = useState('');
  const [failing, setFailing] = useState<Statement | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const data = await partnersService.statements(month);
      setRows(data);
    } catch (err) {
      setError(errorMessage(err, 'تعذر تحميل الكشوف'));
      setRows([]);
    }
  }, [month]);
  useEffect(() => {
    // Fetch after paint (and again whenever the filter changes).
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const run = async (fn: () => Promise<unknown>) => {
    setError('');
    try {
      await fn();
      await load();
    } catch (err) {
      setError(errorMessage(err, 'تعذر تنفيذ العملية'));
    }
  };

  const pay = async (event: FormEvent) => {
    event.preventDefault();
    if (!paying) return;
    if (!reference.trim()) return setPayError('رقم الحوالة مطلوب');
    try {
      await partnersService.payStatement(paying.id, { method, reference: reference.trim(), receipt });
      setPaying(null);
      await load();
    } catch (err) {
      setPayError(errorMessage(err, 'تعذر تسجيل الدفع'));
    }
  };

  const openReceipt = async (s: Statement) => {
    const r = await partnersService.receipt(s.id).catch(() => null);
    if (r?.url) window.open(r.url, '_blank', 'noopener');
  };

  const payable = rows?.filter((r) => r.status !== 'CARRIED_OVER') ?? [];
  const sum = (status: StatementStatus[]) => payable.filter((r) => status.includes(r.status)).reduce((n, r) => n + r.total, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <MonthPicker month={month} onChange={setMonth} />
        {isOwner && month < thisMonth() && (
          <PrimaryActionButton onClick={() => void run(() => partnersService.closeMonth(month))}>إغلاق {monthLabel(month)}</PrimaryActionButton>
        )}
      </div>
      <p className="text-xs text-zinc-500">يُغلق الشهر تلقائياً الساعة 12:30 فجر يوم 1. الإغلاق اليدوي لا يكرر كشفاً موجوداً.</p>
      {error && <AlertMessage>{error}</AlertMessage>}
      {rows && rows.length > 0 && (
        <SummaryStrip
          items={[
            { label: 'بانتظار الاعتماد', value: money(sum(['DRAFT'])), tone: 'amber' },
            { label: 'معتمد للدفع', value: money(sum(['APPROVED', 'FAILED'])) },
            { label: 'مدفوع', value: money(sum(['PAID'])), tone: 'green' },
            { label: 'يوم الدفع', value: rows[0].payoutDay },
          ]}
        />
      )}
      <TableShell>
        {!rows ? (
          <p className="py-10 text-center text-sm text-zinc-400">جاري التحميل…</p>
        ) : rows.length === 0 ? (
          <EmptyState kind="files" icon={FileText} title="لا توجد كشوف لهذا الشهر" />
        ) : (
          <table className="w-full min-w-[960px] text-sm">
            <HeadRow>
              <Th>الشريك</Th>
              <Th>الراتب</Th>
              <Th>العمولات</Th>
              <Th>خصومات</Th>
              <Th>مرحّل</Th>
              <Th>الصافي</Th>
              <Th>الحالة</Th>
              <Th>الدفع</Th>
              <Th />
            </HeadRow>
            <tbody className="divide-y divide-zinc-100">
              {rows.map((s) => {
                const earned = s.signup + s.subscription + s.adjustmentsUp + s.bonuses + Math.max(0, s.adminAdjustments);
                const minus = s.adjustmentsDown + s.refunds + Math.min(0, s.adminAdjustments);
                return (
                  <tr key={s.id} className="text-zinc-700 hover:bg-zinc-50/70">
                    <Td>
                      <button type="button" onClick={() => setDetail(s)} className="text-right">
                        <span className="block font-semibold text-zinc-950 hover:underline">{s.partner.name}</span>
                        <span className="block text-xs text-zinc-500" dir="ltr">{s.partner.publicId}</span>
                      </button>
                    </Td>
                    <Td className="tabular-nums">{s.salary ? money(s.salary) : '—'}</Td>
                    <Td className="tabular-nums">{earned ? money(earned) : '—'}</Td>
                    <Td className="tabular-nums text-rose-600">{minus ? money(minus) : '—'}</Td>
                    <Td className="tabular-nums text-zinc-500">{s.carriedIn ? money(s.carriedIn) : '—'}</Td>
                    <Td className="font-semibold tabular-nums">{money(s.total)}</Td>
                    <Td>
                      <Pill tone={tone(s.status)}>{STATEMENT_LABEL[s.status]}</Pill>
                      {s.final && <span className="mr-1"><Pill tone="grey">نهائي</Pill></span>}
                    </Td>
                    <Td className="text-xs text-zinc-500">
                      {s.status === 'PAID' ? (s.reference ?? '') : !s.partner.identityVerifiedAt && s.status !== 'CARRIED_OVER' ? <span className="text-rose-600">الهوية غير متحقق منها</span> : (s.partner.payoutAccount ?? '')}
                    </Td>
                    <Td>
                      <RowMenu label={`خيارات ${s.partner.name}`}>
                        {(close) => (
                          <>
                            <MenuItem icon={<FileText className="h-4 w-4" />} label="التفاصيل" onClick={() => { close(); setDetail(s); }} />
                            {isOwner && s.status === 'DRAFT' && (
                              <MenuItem icon={<BadgeCheck className="h-4 w-4" />} label="اعتماد للدفع" onClick={() => { close(); void run(() => partnersService.approveStatement(s.id)); }} />
                            )}
                            {canPay && (s.status === 'APPROVED' || s.status === 'FAILED') && (
                              <MenuItem
                                icon={<Wallet className="h-4 w-4" />}
                                label="تسجيل الدفع"
                                onClick={() => {
                                  close();
                                  setMethod(s.partner.payoutMethod ?? 'ZAIN_CASH');
                                  setReference('');
                                  setReceipt(null);
                                  setPayError('');
                                  setPaying(s);
                                }}
                              />
                            )}
                            {canPay && s.status === 'APPROVED' && (
                              <MenuItem icon={<CircleX className="h-4 w-4" />} label="فشل التحويل" tone="danger" onClick={() => { close(); setFailing(s); }} />
                            )}
                            {s.invoiceKey && <MenuItem icon={<Receipt className="h-4 w-4" />} label="الإيصال" onClick={() => { close(); void openReceipt(s); }} />}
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

      {detail && (
        <SideDrawer title={detail.partner.name} subtitle={`${monthLabel(detail.month)} · ${STATEMENT_LABEL[detail.status]}`} icon={<FileText className="h-6 w-6" />} maxWidth="max-w-md" onClose={() => setDetail(null)}>
          <ul className="divide-y divide-zinc-100 rounded-2xl border border-zinc-100 text-sm">
            {LINES.filter((l) => detail[l.key]).map((l) => (
              <li key={l.key} className="flex justify-between px-4 py-2.5">
                <span className="text-zinc-600">{l.label}</span>
                <span className="font-medium tabular-nums">{money(detail[l.key] as number)}</span>
              </li>
            ))}
            <li className="flex justify-between bg-zinc-50 px-4 py-3">
              <span className="font-semibold">الصافي</span>
              <span className="font-semibold tabular-nums">{money(detail.total)}</span>
            </li>
          </ul>
          {detail.lateCount > 0 && <p className="mt-3 text-xs text-zinc-500">{detail.lateCount} حركة اعتُمدت بعد إغلاق شهرها وأضيفت هنا.</p>}
          {detail.status === 'CARRIED_OVER' && <p className="mt-3 text-xs text-zinc-500">أقل من الحد الأدنى، يُرحّل للشهر القادم.</p>}
          {detail.failureNote && <p className="mt-3 text-xs text-rose-600">{detail.failureNote}</p>}
        </SideDrawer>
      )}

      {paying && (
        <DrawerForm onSubmit={pay}>
          <SideDrawer
            title={`دفع ${paying.partner.name}`}
            subtitle={money(paying.total)}
            icon={<Wallet className="h-6 w-6" />}
            maxWidth="max-w-md"
            onClose={() => setPaying(null)}
            footer={<DrawerFooter onCancel={() => setPaying(null)} submitLabel="تم الدفع" />}
          >
            <div className="grid grid-cols-1 gap-5">
              <p className="text-sm text-zinc-600">
                الحساب: <span dir="ltr" className="font-medium">{paying.partner.payoutAccount ?? '—'}</span>
              </p>
              <SelectField label="طريقة الدفع" value={method} options={METHODS} onChange={setMethod} />
              <FormField label="رقم الحوالة" value={reference} required onChange={setReference} />
              <div>
                <input ref={fileInput} type="file" accept={RECEIPT_ACCEPT} className="hidden" onChange={(e) => setReceipt(e.target.files?.[0] ?? null)} />
                <button type="button" onClick={() => fileInput.current?.click()} className="inline-flex h-11 items-center gap-2 rounded-2xl border border-dashed border-zinc-300 px-4 text-sm font-medium text-zinc-600 hover:bg-zinc-50">
                  <Paperclip className="h-4 w-4" />
                  {receipt ? receipt.name : 'إرفاق الإيصال'}
                </button>
              </div>
              {payError && <AlertMessage>{payError}</AlertMessage>}
            </div>
          </SideDrawer>
        </DrawerForm>
      )}

      {failing && (
        <ReasonForm
          title="فشل التحويل"
          submitLabel="تسجيل"
          reasonLabel="ماذا حدث"
          onClose={() => setFailing(null)}
          onSubmit={async (note) => {
            await partnersService.failStatement(failing.id, note);
            await load();
          }}
        />
      )}
    </div>
  );
};
