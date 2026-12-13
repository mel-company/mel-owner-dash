import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { ChevronLeft, ChevronRight, FileText, Paperclip, Receipt, Undo2, Wallet } from 'lucide-react';
import {
  AlertMessage,
  ConfirmDeleteModal,
  DrawerFooter,
  DrawerForm,
  EmptyState,
  FormField,
  MenuItem,
  RowMenu,
  SideDrawer,
  TableShell,
} from '@/components/dashboard';
import { UserAvatar } from '@/components/UserAvatar';
import { cn } from '@/lib/utils';
import {
  salesTeamService,
  type CommissionLine,
  type SalesPayRow,
} from '@/services/salesTeamService';

/**
 * الرواتب: one month of sales team pay.
 *
 * Salary + commission per member, worked out live by the server until the
 * month is marked paid; then the recorded figures, the amount sent and the
 * transfer receipt are shown instead.
 */

const money = (n: number) => `${Math.round(n).toLocaleString('en-US')} د.ع`;

/** Current Baghdad month, `YYYY-MM`. */
const thisMonth = () => new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 7);

const shiftMonth = (month: string, by: number) => {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return d.toISOString().slice(0, 7);
};

const MONTHS = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'];
const monthLabel = (month: string) => {
  const [y, m] = month.split('-').map(Number);
  return `${MONTHS[m - 1]} ${y}`;
};

const KIND_LABEL: Record<CommissionLine['kind'], string> = {
  SIGNUP: 'تسجيل متجر',
  RENEWAL: 'أول تجديد',
};

const INVOICE_ACCEPT = 'image/jpeg,image/png,image/webp,application/pdf';

const errorMessage = (err: unknown, fallback: string) => {
  const message = (err as { response?: { data?: { message?: string | string[] } } })?.response?.data?.message;
  if (Array.isArray(message)) return message[0] ?? fallback;
  return message || fallback;
};

export const SalesPayTab = () => {
  const [month, setMonth] = useState(thisMonth);
  const [rows, setRows] = useState<SalesPayRow[] | null>(null);
  const [error, setError] = useState('');

  const [paying, setPaying] = useState<SalesPayRow | null>(null);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [invoice, setInvoice] = useState<File | null>(null);
  const [formError, setFormError] = useState('');
  const invoiceInput = useRef<HTMLInputElement>(null);

  const [detail, setDetail] = useState<SalesPayRow | null>(null);
  const [lines, setLines] = useState<CommissionLine[] | null>(null);
  const [toUndo, setToUndo] = useState<SalesPayRow | null>(null);

  const load = useCallback(async () => {
    setError('');
    try {
      const result = await salesTeamService.payMonth(month);
      setRows(result.data ?? []);
    } catch (err) {
      setRows([]);
      setError(errorMessage(err, 'تعذر تحميل الرواتب'));
    }
  }, [month]);

  useEffect(() => {
    setRows(null);
    void load();
  }, [load]);

  const openPay = (row: SalesPayRow) => {
    setPaying(row);
    setAmount(String(Math.round(row.total)));
    setNote('');
    setInvoice(null);
    setFormError('');
  };

  const openDetail = async (row: SalesPayRow) => {
    setDetail(row);
    setLines(null);
    try {
      setLines(await salesTeamService.payLines(row.member.id, month));
    } catch {
      setLines([]);
    }
  };

  const submitPay = async (event: FormEvent) => {
    event.preventDefault();
    if (!paying) return;
    const value = Number(amount);
    if (!Number.isInteger(value) || value < 0) {
      setFormError('المبلغ يجب أن يكون رقماً صحيحاً');
      return;
    }
    try {
      await salesTeamService.createPayout({ memberId: paying.member.id, month, amount: value, note: note.trim(), invoice });
      setPaying(null);
      await load();
    } catch (err) {
      setFormError(errorMessage(err, 'تعذر تسجيل التحويل'));
    }
  };

  const openInvoice = async (row: SalesPayRow) => {
    if (!row.payout) return;
    // Opened before the request so the browser does not block it as a popup.
    const tab = window.open('', '_blank');
    try {
      const { url } = await salesTeamService.payoutInvoice(row.payout.id);
      if (tab) tab.location.href = url;
    } catch (err) {
      tab?.close();
      setError(errorMessage(err, 'تعذر فتح الإيصال'));
    }
  };

  const undo = async () => {
    if (!toUndo?.payout) return;
    try {
      await salesTeamService.deletePayout(toUndo.payout.id);
      await load();
    } catch (err) {
      setError(errorMessage(err, 'تعذر التراجع'));
    } finally {
      setToUndo(null);
    }
  };

  const isFuture = month > thisMonth();
  const totals = (rows ?? []).reduce(
    (t, r) => ({
      due: t.due + (r.payout ? 0 : r.total),
      sent: t.sent + (r.payout ? r.payout.amount : 0),
    }),
    { due: 0, sent: 0 },
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMonth((m) => shiftMonth(m, -1))}
            className="grid size-9 place-items-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:text-slate-900"
            aria-label="الشهر السابق"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <span className="min-w-[150px] text-center text-base font-semibold text-slate-900">{monthLabel(month)}</span>
          <button
            type="button"
            onClick={() => setMonth((m) => shiftMonth(m, 1))}
            disabled={month >= thisMonth()}
            className="grid size-9 place-items-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:text-slate-900 disabled:opacity-40"
            aria-label="الشهر التالي"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        </div>
        <p className="text-sm font-medium text-slate-500">
          مستحق <span className="text-slate-900">{money(totals.due)}</span>
          <span className="mx-2 text-slate-300">·</span>
          محوّل <span className="text-emerald-600">{money(totals.sent)}</span>
        </p>
      </div>

      {error && <AlertMessage>{error}</AlertMessage>}

      <TableShell>
        {rows === null ? (
          <p className="p-8 text-center text-sm text-slate-400">جاري التحميل…</p>
        ) : rows.length === 0 ? (
          <EmptyState title="لا يوجد أعضاء" />
        ) : (
          <table className="w-full min-w-[860px]">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60 text-xs text-slate-600">
                <th className="px-5 py-4 text-right">العضو</th>
                <th className="px-5 py-4 text-right">الراتب</th>
                <th className="px-5 py-4 text-right">العمولة</th>
                <th className="px-5 py-4 text-right">المجموع</th>
                <th className="px-5 py-4 text-right">الحالة</th>
                <th className="px-5 py-4 text-right">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row) => (
                <tr key={row.member.id} className="text-sm text-slate-700 hover:bg-slate-50/70">
                  <td className="px-5 py-3" data-card="title">
                    <div className="flex items-center gap-3">
                      <UserAvatar team seed={row.member.id} className="size-9" />
                      <div>
                        <p className="font-semibold text-slate-950">{row.member.name}</p>
                        <p className="text-xs text-slate-500">
                          تسجيل {row.member.signupPercent}% · تجديد {row.member.renewalPercent}%
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-3 font-medium tabular-nums">{money(row.salary)}</td>
                  <td className="px-5 py-3">
                    <button type="button" onClick={() => void openDetail(row)} className="text-right hover:underline">
                      <span className="block font-medium tabular-nums">{money(row.commission)}</span>
                      <span className="block text-xs text-slate-500">
                        {row.signups} تسجيل · {row.renewals} تجديد
                      </span>
                    </button>
                  </td>
                  <td className="px-5 py-3 font-semibold tabular-nums text-slate-950">{money(row.total)}</td>
                  <td className="px-5 py-3">
                    {row.payout ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
                        حُوّل {money(row.payout.amount)}
                      </span>
                    ) : (
                      <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-500">لم يُحوّل</span>
                    )}
                  </td>
                  <td className="px-5 py-3">
                    {row.payout ? (
                      <RowMenu label={`خيارات ${row.member.name}`}>
                        {(close) => (
                          <>
                            <MenuItem
                              icon={<Receipt className="h-4 w-4" />}
                              label="الإيصال"
                              disabled={!row.payout?.hasInvoice}
                              onClick={() => { close(); void openInvoice(row); }}
                            />
                            <MenuItem
                              icon={<Undo2 className="h-4 w-4" />}
                              label="تراجع عن التحويل"
                              tone="danger"
                              onClick={() => { close(); setToUndo(row); }}
                            />
                          </>
                        )}
                      </RowMenu>
                    ) : (
                      <button
                        type="button"
                        disabled={isFuture}
                        onClick={() => openPay(row)}
                        className="h-8 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                      >
                        تحويل
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </TableShell>

      {paying && (
        <DrawerForm onSubmit={submitPay}>
          <SideDrawer
            title="تسجيل التحويل"
            subtitle={`${paying.member.name} · ${monthLabel(month)}`}
            icon={<Wallet className="h-6 w-6" />}
            maxWidth="max-w-md"
            onClose={() => setPaying(null)}
            footer={<DrawerFooter onCancel={() => setPaying(null)} submitLabel="تم التحويل" />}
          >
            <div className="grid grid-cols-1 gap-5">
              <dl className="divide-y divide-slate-100 rounded-2xl border border-slate-100 text-sm">
                <div className="flex justify-between px-4 py-3"><dt className="text-slate-500">الراتب</dt><dd className="font-medium tabular-nums">{money(paying.salary)}</dd></div>
                <div className="flex justify-between px-4 py-3"><dt className="text-slate-500">العمولة</dt><dd className="font-medium tabular-nums">{money(paying.commission)}</dd></div>
                <div className="flex justify-between px-4 py-3"><dt className="font-medium text-slate-700">المجموع</dt><dd className="font-semibold tabular-nums">{money(paying.total)}</dd></div>
                {paying.member.payoutAccount && (
                  <div className="flex justify-between px-4 py-3"><dt className="text-slate-500">حساب التحويل</dt><dd className="font-medium" dir="ltr">{paying.member.payoutAccount}</dd></div>
                )}
              </dl>
              <FormField label="المبلغ المحوّل (د.ع)" value={amount} type="number" required onChange={setAmount} />
              <FormField label="ملاحظة" value={note} onChange={setNote} />
              <div>
                <span className="mb-2 block text-sm font-medium text-slate-700">الإيصال</span>
                {invoice ? (
                  <div className="flex h-12 items-center gap-2 rounded-2xl border border-slate-200 px-4">
                    <FileText className="h-4 w-4 shrink-0 text-slate-400" />
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-700" dir="ltr">{invoice.name}</span>
                    <button type="button" onClick={() => setInvoice(null)} className="text-xs font-medium text-red-600 hover:underline">إزالة</button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => invoiceInput.current?.click()}
                    className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
                  >
                    <Paperclip className="h-4 w-4" />
                    رفع صورة أو PDF
                  </button>
                )}
                <input
                  ref={invoiceInput}
                  type="file"
                  accept={INVOICE_ACCEPT}
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0] ?? null;
                    event.target.value = '';
                    if (file && file.size > 5 * 1024 * 1024) {
                      setFormError('الإيصال أكبر من 5MB');
                      return;
                    }
                    setInvoice(file);
                  }}
                />
              </div>
              {formError && <AlertMessage>{formError}</AlertMessage>}
            </div>
          </SideDrawer>
        </DrawerForm>
      )}

      {detail && (
        <SideDrawer
          title={`عمولة ${detail.member.name}`}
          subtitle={`${monthLabel(month)} · تسجيل ${detail.member.signupPercent}% · تجديد ${detail.member.renewalPercent}%`}
          icon={<Receipt className="h-6 w-6" />}
          maxWidth="max-w-xl"
          onClose={() => setDetail(null)}
        >
          {detail.payout && (
            <p className="mb-4 rounded-2xl bg-slate-50 p-3 text-xs font-semibold text-slate-500">
              هذا الشهر محوّل: المبالغ المسجلة عند التحويل لا تتغير. القائمة أدناه حسب النسبة الحالية.
            </p>
          )}
          {lines === null ? (
            <p className="py-8 text-center text-sm text-slate-400">جاري التحميل…</p>
          ) : lines.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">لا توجد عمولات هذا الشهر</p>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-100">
              {lines.map((line) => (
                <li key={`${line.kind}-${line.id}`} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900">{line.storeName || line.accountName || '—'}</p>
                    <p className="text-xs text-slate-500">
                      {KIND_LABEL[line.kind]} · {new Date(line.at).toLocaleDateString('en-GB', { timeZone: 'Asia/Baghdad' })} · {line.percent}% من {line.planName ? `${line.planName} ` : ''}{money(line.base)}
                    </p>
                  </div>
                  <span className={cn('shrink-0 text-sm font-semibold tabular-nums', line.commission > 0 ? 'text-emerald-600' : 'text-slate-400')}>
                    {money(line.commission)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </SideDrawer>
      )}

      {toUndo && (
        <ConfirmDeleteModal
          title="تراجع عن التحويل"
          description={`سيعود شهر ${monthLabel(month)} لـ${toUndo.member.name} إلى «لم يُحوّل».`}
          confirmLabel="تراجع"
          onClose={() => setToUndo(null)}
          onConfirm={undo}
        />
      )}
    </div>
  );
};
