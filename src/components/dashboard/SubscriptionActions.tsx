import { useEffect, useRef, useState } from 'react';
import {
  CalendarClock,
  FileText,
  Loader2,
  Paperclip,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  Undo2,
  XCircle,
} from 'lucide-react';
import {
  AlertMessage,
  ConfirmDeleteModal,
  DrawerFooter,
  DrawerForm,
  FormField,
  SelectField,
  SideDrawer,
  SwitchField,
} from '@/components/dashboard';
import {
  MANUAL_RENEWAL_REASONS,
  manualRenewalReasonLabel,
  systemSubscriptionsService,
  type ManualRenewal,
  type ManualRenewalReason,
  type RecentGatewayPayment,
  type Subscription,
} from '@/services/systemSubscriptionsService';
import { plansService, type Plan } from '@/services/plansService';
import { apiErrorMessage } from '@/services/domainHealthService';

/**
 * The operator's subscription controls.
 *
 * Every one of these five routes has existed, worked and been tested on the
 * server for as long as the admin dashboard has; `systemSubscriptionsService`
 * declares all five and **no screen called any of them**. The controller comment
 * on `PUT /subscription/system/:id/renew` even names the admin dashboard as its
 * only caller. So "the operator cannot act" was never a missing API — it was a
 * missing surface.
 *
 * One component rather than two, because it is rendered from both the store
 * detail page and the subscriptions table. `Employees` and `Stores` already hold
 * two near-identical copies of a typed-name confirm between them, which is what
 * a second copy of this would become.
 *
 * Every mutation ends in `onDone()` — a refetch at the call site — rather than
 * patching local state. The server decides a status transition (it refuses to
 * resume a term that has already ended, for one), so what it wrote is the only
 * trustworthy answer, and re-reading is also what proves to the operator that
 * the write landed.
 */
type SubscriptionLike = Pick<
  Subscription,
  'id' | 'status' | 'start_at' | 'end_at'
> & {
  plan?: { id?: string; name?: string; monthly_price?: number } | null;
  store?: { name?: string } | null;
};

const INVOICE_MAX_BYTES = 5 * 1024 * 1024;
const INVOICE_ACCEPT = 'image/png,image/jpeg,image/webp,application/pdf';

/** Gifts are free; every other reason usually means money arrived. */
const paidByDefault = (reason: ManualRenewalReason) => reason !== 'GIFT';

type PendingAction = 'pause' | 'cancel' | null;

export const SubscriptionActions = ({
  subscription,
  onDone,
}: {
  subscription: SubscriptionLike;
  onDone: () => void | Promise<void>;
}) => {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirming, setConfirming] = useState<PendingAction>(null);
  const [showRenew, setShowRenew] = useState(false);
  const [showEdit, setShowEdit] = useState(false);

  const [renewMonths, setRenewMonths] = useState('1');
  const [renewReason, setRenewReason] = useState<ManualRenewalReason>('MANUAL_TRANSFER');
  const [renewNote, setRenewNote] = useState('');
  const [renewPaid, setRenewPaid] = useState(true);
  const [renewAmount, setRenewAmount] = useState('');
  /** Whether the operator typed the amount; until then it follows the months. */
  const [amountTouched, setAmountTouched] = useState(false);
  const [invoice, setInvoice] = useState<File | null>(null);
  /** Gateway payments that may already cover this term; warned about in the renew drawer. */
  const [recentPayments, setRecentPayments] = useState<RecentGatewayPayment[]>([]);
  const invoiceInput = useRef<HTMLInputElement>(null);
  const [editForm, setEditForm] = useState({
    planId: '',
    start_at: '',
    end_at: '',
  });
  const [plans, setPlans] = useState<Plan[]>([]);

  const status = subscription.status;
  /**
   * Whether the paid term still covers today. Only used to decide which buttons
   * to offer: the server refuses to resume a subscription whose `end_at` has
   * passed, and offering a control that is certain to 400 is worse than hiding
   * it.
   */
  const termIsPast = new Date(subscription.end_at).getTime() <= Date.now();

  /**
   * Which actions the server will accept, mirrored from its own guards:
   * `pause` refuses INACTIVE and CANCELLED, `resume` refuses ACTIVE, CANCELLED
   * and an expired term, `cancel` refuses CANCELLED, `renew` refuses CANCELLED.
   */
  const can = {
    pause: status !== 'INACTIVE' && status !== 'CANCELLED',
    resume: status !== 'ACTIVE' && status !== 'CANCELLED' && !termIsPast,
    renew: status !== 'CANCELLED',
    cancel: status !== 'CANCELLED',
    edit: true,
  };

  /**
   * Runs one action and reports whether it landed.
   *
   * It used to return nothing, and the drawers closed unconditionally after
   * awaiting it — so a rejected renewal closed the form and threw away what the
   * operator had typed, leaving the error on the panel behind with no way back
   * except to reopen and retype it.
   */
  const run = async (
    label: string,
    action: () => Promise<unknown>,
    done: string,
  ): Promise<boolean> => {
    try {
      setBusy(label);
      setError('');
      setNotice('');
      await action();
      setNotice(done);
      await onDone();
      return true;
    } catch (err) {
      /**
       * The server's own message. A 401 never reaches here — the axios
       * interceptor clears storage and redirects to /login globally — so there
       * is no point rendering one.
       */
      setError(apiErrorMessage(err, 'تعذر تنفيذ العملية. حاول مرة أخرى.'));
      console.error(`Subscription action ${label} failed:`, err);
      return false;
    } finally {
      setBusy(null);
    }
  };

  /** The plan's list price for the months asked, as a starting amount. */
  const monthlyPrice = (): number | null => {
    const own = subscription.plan?.monthly_price;
    if (typeof own === 'number') return own;
    const listed = plans.find((plan) => plan.id === subscription.plan?.id);
    return typeof listed?.monthly_price === 'number' ? listed.monthly_price : null;
  };

  const suggestedAmount = (months: string): string => {
    const price = monthlyPrice();
    const count = Number(months);
    return price != null && Number.isInteger(count) && count > 0
      ? String(price * count)
      : '';
  };

  const openRenew = async () => {
    setRenewMonths('1');
    setRenewReason('MANUAL_TRANSFER');
    setRenewNote('');
    setRenewPaid(true);
    setAmountTouched(false);
    setInvoice(null);
    setRenewAmount(suggestedAmount('1'));
    setError('');
    setRecentPayments([]);
    setShowRenew(true);

    systemSubscriptionsService
      .getRecentGatewayPayments(subscription.id)
      .then(setRecentPayments)
      .catch(() => setRecentPayments([]));

    // The price for the suggested amount, when the caller did not pass it.
    if (subscription.plan?.monthly_price == null && plans.length === 0) {
      try {
        const response = await plansService.getAllPlans();
        const rows = response.data || [];
        setPlans(rows);
        const price = rows.find((plan) => plan.id === subscription.plan?.id)
          ?.monthly_price;
        if (typeof price === 'number') {
          setRenewAmount((current) => current || String(price));
        }
      } catch (err) {
        console.error('Could not load plans for the renewal amount:', err);
      }
    }
  };

  const changeRenewMonths = (value: string) => {
    setRenewMonths(value);
    if (!amountTouched) setRenewAmount(suggestedAmount(value));
  };

  const changeRenewReason = (reason: ManualRenewalReason) => {
    setRenewReason(reason);
    setRenewPaid(paidByDefault(reason));
  };

  const pickInvoice = (file: File | undefined) => {
    if (invoiceInput.current) invoiceInput.current.value = '';
    if (!file) return;
    if (file.size > INVOICE_MAX_BYTES) {
      setError('حجم الفاتورة أكبر من 5 ميغابايت.');
      return;
    }
    if (!INVOICE_ACCEPT.split(',').includes(file.type)) {
      setError('الفاتورة يجب أن تكون صورة أو PDF.');
      return;
    }
    setError('');
    setInvoice(file);
  };

  const openEdit = async () => {
    setEditForm({
      planId: subscription.plan?.id || '',
      start_at: toDateInput(subscription.start_at),
      end_at: toDateInput(subscription.end_at),
    });
    setError('');
    setShowEdit(true);

    // Fetched when the drawer opens, not on mount: most visits to this page
    // never touch it, and the catalogue is only needed to offer a plan.
    if (plans.length === 0) {
      try {
        const response = await plansService.getAllPlans();
        setPlans(response.data || []);
      } catch (err) {
        console.error('Could not load plans for the subscription editor:', err);
      }
    }
  };

  const submitRenew = async () => {
    const months = Number(renewMonths);
    // Checked here so the refusal reads in Arabic rather than arriving as a
    // validation error on a number this form asked for. The DTO caps it at 24.
    if (!Number.isInteger(months) || months < 1 || months > 24) {
      setError('عدد الأشهر يجب أن يكون رقماً صحيحاً بين 1 و 24.');
      return;
    }
    const amount = Number(renewAmount);
    if (renewPaid && (!Number.isFinite(amount) || amount <= 0)) {
      setError('اكتب المبلغ الذي دفعه التاجر.');
      return;
    }
    if (renewReason === 'OTHER' && !renewNote.trim()) {
      setError('اكتب السبب في الملاحظة.');
      return;
    }
    const ok = await run(
      'renew',
      () =>
        systemSubscriptionsService.renewSubscription(subscription.id, {
          durationMonths: months,
          reason: renewReason,
          note: renewNote.trim() || undefined,
          paid: renewPaid,
          amount: renewPaid ? amount : undefined,
          invoice,
        }),
      renewPaid
        ? `تم تجديد الاشتراك ${months} شهر وأُضيف المبلغ إلى الحسابات.`
        : `تم تجديد الاشتراك ${months} شهر.`,
    );
    // Kept open on failure so the error is beside the field that caused it and
    // the operator can correct and resubmit.
    if (ok) setShowRenew(false);
  };

  const submitEdit = async () => {
    if (!editForm.start_at || !editForm.end_at) {
      setError('تاريخ البدء وتاريخ الانتهاء مطلوبان.');
      return;
    }
    if (new Date(editForm.start_at) >= new Date(editForm.end_at)) {
      setError('تاريخ البدء يجب أن يكون قبل تاريخ الانتهاء.');
      return;
    }
    const ok = await run(
      'edit',
      () =>
        systemSubscriptionsService.updateSubscription(subscription.id, {
          ...(editForm.planId ? { planId: editForm.planId } : {}),
          // The original instants are passed so an untouched date round-trips
          // to exactly what was stored.
          start_at: fromDateInput(editForm.start_at, subscription.start_at),
          end_at: fromDateInput(editForm.end_at, subscription.end_at),
        }),
      'تم تحديث الاشتراك.',
    );
    if (ok) setShowEdit(false);
  };

  return (
    <div className="space-y-3">
      {error && <AlertMessage>{error}</AlertMessage>}
      {notice && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
          {notice}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {can.pause && (
          <ActionButton
            icon={<Pause className="h-4 w-4" />}
            label="إيقاف مؤقت"
            tone="amber"
            busy={busy === 'pause'}
            onClick={() => setConfirming('pause')}
          />
        )}
        {can.resume && (
          <ActionButton
            icon={<Play className="h-4 w-4" />}
            label="استئناف"
            tone="green"
            busy={busy === 'resume'}
            // Restorative, so it fires immediately — the same split
            // `PaymentMethods` makes for gateway activation.
            onClick={() =>
              run(
                'resume',
                () =>
                  systemSubscriptionsService.resumeSubscription(
                    subscription.id,
                  ),
                'تم استئناف الاشتراك.',
              )
            }
          />
        )}
        {can.renew && (
          <ActionButton
            icon={<RotateCcw className="h-4 w-4" />}
            label="تجديد"
            tone="violet"
            busy={busy === 'renew'}
            onClick={() => void openRenew()}
          />
        )}
        {can.edit && (
          <ActionButton
            icon={<Pencil className="h-4 w-4" />}
            label="تعديل المدة والخطة"
            tone="slate"
            busy={busy === 'edit'}
            onClick={openEdit}
          />
        )}
        {can.cancel && (
          <ActionButton
            icon={<XCircle className="h-4 w-4" />}
            label="إلغاء"
            tone="red"
            busy={busy === 'cancel'}
            onClick={() => setConfirming('cancel')}
          />
        )}
      </div>

      {confirming === 'pause' && (
        <ConfirmDeleteModal
          title="إيقاف الاشتراك مؤقتاً؟"
          description="سيفقد المتجر مزايا باقته حتى يُستأنف الاشتراك. مدة الاشتراك لا تتوقف."
          confirmLabel="إيقاف مؤقت"
          onClose={() => setConfirming(null)}
          onConfirm={() => {
            setConfirming(null);
            void run(
              'pause',
              () =>
                systemSubscriptionsService.pauseSubscription(subscription.id),
              'تم إيقاف الاشتراك مؤقتاً.',
            );
          }}
        />
      )}

      {confirming === 'cancel' && (
        <ConfirmDeleteModal
          title="إلغاء الاشتراك؟"
          /* Accurate about what cancelling does: the status changes and nothing
             else. No store is deleted and no data is removed. */
          description="سيتم تغيير حالة الاشتراك إلى «ملغى». لا يُحذف المتجر ولا بياناته، ويمكن إنشاء اشتراك جديد لاحقاً."
          confirmLabel="إلغاء الاشتراك"
          onClose={() => setConfirming(null)}
          onConfirm={() => {
            setConfirming(null);
            void run(
              'cancel',
              () =>
                systemSubscriptionsService.cancelSubscription(subscription.id),
              'تم إلغاء الاشتراك.',
            );
          }}
        />
      )}

      {showRenew && (
        <DrawerForm
          onSubmit={(event) => {
            event.preventDefault();
            return submitRenew();
          }}
        >
          <SideDrawer
            title="تجديد الاشتراك"
            subtitle={subscription.store?.name}
            icon={<CalendarClock className="h-6 w-6" />}
            maxWidth="max-w-lg"
            onClose={() => setShowRenew(false)}
            footer={
              <DrawerFooter
                onCancel={() => setShowRenew(false)}
                submitLabel="تجديد"
              />
            }
          >
            {error && <AlertMessage>{error}</AlertMessage>}
            {recentPayments.length > 0 && <RecentPaymentsWarning payments={recentPayments} />}
            <div className="grid grid-cols-1 gap-5">
              <SelectField
                label="السبب"
                value={renewReason}
                required
                options={MANUAL_RENEWAL_REASONS}
                onChange={(value) =>
                  changeRenewReason(value as ManualRenewalReason)
                }
              />

              <FormField
                label="عدد الأشهر (1 - 24)"
                type="number"
                value={renewMonths}
                required
                onChange={changeRenewMonths}
              />

              <FormField
                label={renewReason === 'OTHER' ? 'ملاحظة' : 'ملاحظة (اختياري)'}
                value={renewNote}
                placeholder={
                  renewReason === 'DISCOUNT' ? 'مثال: خصم 50٪ لأول 3 أشهر' : ''
                }
                onChange={setRenewNote}
              />

              <SwitchField
                label="التاجر دفع"
                checked={renewPaid}
                onChange={setRenewPaid}
              />

              {renewPaid && (
                <FormField
                  label="المبلغ المستلم (د.ع)"
                  type="number"
                  value={renewAmount}
                  required
                  onChange={(value) => {
                    setAmountTouched(true);
                    setRenewAmount(value);
                  }}
                />
              )}

              <div>
                <span className="mb-2 block text-sm font-medium text-zinc-700">
                  الفاتورة (اختياري)
                </span>
                {invoice ? (
                  <div className="flex h-10 items-center gap-2 rounded-xl border border-zinc-200 px-4">
                    <FileText className="h-4 w-4 shrink-0 text-zinc-400" />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-zinc-700" dir="ltr">
                      {invoice.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => setInvoice(null)}
                      className="text-xs font-medium text-red-600 hover:underline"
                    >
                      إزالة
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => invoiceInput.current?.click()}
                    className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-300 text-sm font-medium text-zinc-600 transition hover:bg-zinc-50"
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
                  onChange={(event) => pickInvoice(event.target.files?.[0])}
                />
              </div>
            </div>
            <p className="mt-4 rounded-2xl bg-zinc-50 p-4 text-sm text-zinc-500">
              {renewPaid
                ? 'يُضاف المبلغ إلى صفحة الحسابات كدفعة يدوية.'
                : 'تجديد بدون دفع: لا يُضاف شيء إلى الحسابات.'}
            </p>
          </SideDrawer>
        </DrawerForm>
      )}

      {showEdit && (
        <DrawerForm
          onSubmit={(event) => {
            event.preventDefault();
            return submitEdit();
          }}
        >
          <SideDrawer
            title="تعديل الاشتراك"
            subtitle={subscription.store?.name}
            icon={<Pencil className="h-6 w-6" />}
            maxWidth="max-w-lg"
            onClose={() => setShowEdit(false)}
            footer={
              <DrawerFooter
                onCancel={() => setShowEdit(false)}
                submitLabel="حفظ التغييرات"
              />
            }
          >
            {error && <AlertMessage>{error}</AlertMessage>}
            <div className="grid grid-cols-1 gap-5">
              <SelectField
                label="الخطة"
                value={editForm.planId}
                options={plans.map((plan) => ({
                  value: plan.id,
                  label: plan.name,
                }))}
                onChange={(value) =>
                  setEditForm((current) => ({ ...current, planId: value }))
                }
              />
              <FormField
                label="تاريخ البدء"
                type="date"
                value={editForm.start_at}
                required
                onChange={(value) =>
                  setEditForm((current) => ({ ...current, start_at: value }))
                }
              />
              <FormField
                label="تاريخ الانتهاء"
                type="date"
                value={editForm.end_at}
                required
                onChange={(value) =>
                  setEditForm((current) => ({ ...current, end_at: value }))
                }
              />
            </div>
          </SideDrawer>
        </DrawerForm>
      )}
    </div>
  );
};

// Outline buttons; only the risky ones turn red on hover (Warid ops: no tinted fills).
const TONES: Record<string, string> = {
  amber: 'text-zinc-700 hover:bg-zinc-50',
  green: 'text-zinc-700 hover:bg-zinc-50',
  violet: 'text-zinc-700 hover:bg-zinc-50',
  red: 'text-red-600 hover:border-red-200 hover:bg-red-50',
  slate: 'text-zinc-700 hover:bg-zinc-50',
};

const ActionButton = ({
  icon,
  label,
  tone,
  busy,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  tone: keyof typeof TONES | string;
  busy?: boolean;
  onClick: () => void;
}) => (
  <button
    type="button"
    onClick={onClick}
    disabled={busy}
    className={`inline-flex h-8 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-medium transition active:scale-[0.97] disabled:opacity-60 [&_svg]:size-3.5 ${
      TONES[tone] ?? TONES.slate
    }`}
  >
    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : icon}
    {label}
  </button>
);

/**
 * `YYYY-MM-DD` for an `<input type="date">`, in the **operator's own**
 * timezone.
 *
 * This used `toISOString().slice(0,10)`, which is UTC. Baghdad is UTC+3, so a
 * term ending 2026-11-05T01:30+03:00 is stored as 2026-11-04T22:30Z and the
 * input showed 2026-11-04 — a day earlier than the date the operator sees
 * everywhere else on the page.
 */
const toDateInput = (value: string): string => {
  const at = new Date(value);
  if (Number.isNaN(at.getTime())) return '';
  const local = new Date(at.getTime() - at.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
};

/**
 * A `YYYY-MM-DD` from the picker back into an instant, keeping the time of day
 * the term already had.
 *
 * Writing `new Date(ymd).toISOString()` anchors to midnight **UTC**, so
 * combined with the UTC read above, opening the edit drawer and saving without
 * touching the dates moved `end_at` backwards by up to ~24 hours — a merchant
 * silently losing most of a day they had paid for. Reading local and writing
 * back the original clock time makes the round-trip lossless: an operator who
 * changes only the plan changes only the plan.
 */
const fromDateInput = (ymd: string, original?: string): string => {
  const [year, month, day] = ymd.split('-').map(Number);
  const at = original ? new Date(original) : null;
  const base =
    at && !Number.isNaN(at.getTime()) ? at : new Date(`${ymd}T00:00:00`);

  const next = new Date(base);
  next.setFullYear(year, month - 1, day);
  return next.toISOString();
};

export default SubscriptionActions;

/**
 * Creating a subscription for a store that has none.
 *
 * `createSystem` — the operator's store-creation route — creates no
 * subscription and ignores any plan it is sent, so every store made from the
 * admin dashboard arrives with no plan and no term. `POST /subscription/system`
 * is the only route that can give it one, the service had no method for it, and
 * no screen could call one. So those stores were stuck unsubscribed with
 * nothing in the product able to fix it.
 *
 * Defaults to one month from today on the first enabled plan, because that is
 * the overwhelmingly common case and an operator correcting a date is cheaper
 * than an operator entering two.
 */
export const CreateSubscriptionPanel = ({
  storeId,
  storeName,
  onDone,
}: {
  storeId: string;
  storeName?: string;
  onDone: () => void | Promise<void>;
}) => {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [plans, setPlans] = useState<Plan[]>([]);
  const [form, setForm] = useState({
    planId: '',
    start_at: toDateInput(new Date().toISOString()),
    end_at: toDateInput(addMonths(new Date(), 1).toISOString()),
  });

  const openDrawer = async () => {
    setError('');
    setOpen(true);
    if (plans.length > 0) return;
    try {
      const response = await plansService.getAllPlans();
      const rows = response.data || [];
      setPlans(rows);
      // The operator still chooses; this only saves the common case a click.
      const firstEnabled = rows.find((plan) => plan.enabled);
      if (firstEnabled) {
        setForm((current) => ({ ...current, planId: firstEnabled.id }));
      }
    } catch (err) {
      setError(apiErrorMessage(err, 'تعذر جلب الباقات.'));
    }
  };

  const submit = async () => {
    if (!form.planId) {
      setError('اختر الباقة.');
      return;
    }
    /**
     * The same guard `submitEdit` carries, and this did not.
     *
     * An empty date slips past the comparison below — `new Date('')` is an
     * Invalid Date and every comparison with NaN is false — and then
     * `fromDateInput('')` throws on `toISOString()`, surfacing as the generic
     * «تعذر إنشاء الاشتراك» instead of naming the field. The inputs are `required`
     * so a browser blocks it today; that is not a reason to leave a path that
     * throws.
     */
    if (!form.start_at || !form.end_at) {
      setError('تاريخ البدء وتاريخ الانتهاء مطلوبان.');
      return;
    }
    if (new Date(form.start_at) >= new Date(form.end_at)) {
      setError('تاريخ البدء يجب أن يكون قبل تاريخ الانتهاء.');
      return;
    }
    try {
      setBusy(true);
      setError('');
      await systemSubscriptionsService.createSubscription({
        storeId,
        planId: form.planId,
        start_at: fromDateInput(form.start_at),
        end_at: fromDateInput(form.end_at),
        status: 'ACTIVE',
      });
      setOpen(false);
      await onDone();
    } catch (err) {
      setError(apiErrorMessage(err, 'تعذر إنشاء الاشتراك.'));
      console.error('Could not create the subscription:', err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={() => void openDrawer()}
        className="inline-flex items-center gap-2 rounded-2xl bg-ink px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-ink/90"
      >
        <CalendarClock className="h-4 w-4" />
        إنشاء اشتراك
      </button>

      {open && (
        <DrawerForm
          onSubmit={(event) => {
            event.preventDefault();
            return submit();
          }}
        >
          <SideDrawer
            title="إنشاء اشتراك"
            subtitle={storeName}
            icon={<CalendarClock className="h-6 w-6" />}
            maxWidth="max-w-lg"
            onClose={() => setOpen(false)}
            footer={
              <DrawerFooter
                onCancel={() => setOpen(false)}
                submitLabel={busy ? 'جاري الإنشاء...' : 'إنشاء الاشتراك'}
              />
            }
          >
            {error && <AlertMessage>{error}</AlertMessage>}
            <div className="grid grid-cols-1 gap-5">
              <SelectField
                label="الباقة"
                value={form.planId}
                required
                options={plans.map((plan) => ({
                  value: plan.id,
                  label: plan.enabled ? plan.name : `${plan.name} (معطلة)`,
                }))}
                onChange={(value) =>
                  setForm((current) => ({ ...current, planId: value }))
                }
              />
              <FormField
                label="تاريخ البدء"
                type="date"
                value={form.start_at}
                required
                onChange={(value) =>
                  setForm((current) => ({ ...current, start_at: value }))
                }
              />
              <FormField
                label="تاريخ الانتهاء"
                type="date"
                value={form.end_at}
                required
                onChange={(value) =>
                  setForm((current) => ({ ...current, end_at: value }))
                }
              />
            </div>
            <p className="mt-4 rounded-2xl bg-zinc-50 p-4 text-sm text-zinc-500">
              هذا الاشتراك يُمنح بدون دفع، ولا يستهلك التجربة المجانية
              للتاجر.
            </p>
          </SideDrawer>
        </DrawerForm>
      )}
    </div>
  );
};

/** Whole months, matching the server's own `extendTerm`. */
const addMonths = (from: Date, months: number): Date => {
  const at = new Date(from);
  at.setMonth(at.getMonth() + months);
  return at;
};

/**
 * سجل التجديد اليدوي: every renewal an operator made from here, with its
 * reason, whether the merchant paid, and the invoice. A plain dense table.
 * `refreshKey` changes when the term does, so a new renewal shows at once.
 */
export const ManualRenewalHistory = ({
  subscriptionId,
  refreshKey,
  onChanged,
}: {
  subscriptionId: string;
  refreshKey?: string;
  /** Called after an undo, so the page reloads the term. */
  onChanged?: () => void | Promise<void>;
}) => {
  const [rows, setRows] = useState<ManualRenewal[] | null>(null);
  const [undoing, setUndoing] = useState<ManualRenewal | null>(null);
  const [undoError, setUndoError] = useState('');

  useEffect(() => {
    let alive = true;
    systemSubscriptionsService
      .getManualRenewals(subscriptionId)
      .then((data) => {
        if (alive) setRows(data);
      })
      .catch((err) => {
        // An older server has no such route; the table just stays hidden.
        console.error('Could not load manual renewals:', err);
        if (alive) setRows([]);
      });
    return () => {
      alive = false;
    };
  }, [subscriptionId, refreshKey]);

  if (!rows || rows.length === 0) return null;

  return (
    <div className="pt-2">
      <p className="mb-2 text-sm font-medium text-zinc-400">سجل التجديد اليدوي</p>
      {undoError && <AlertMessage>{undoError}</AlertMessage>}
      <div className="overflow-x-auto rounded-2xl border border-zinc-200">
        <table className="w-full min-w-[520px] text-sm">
          <thead>
            <tr className="border-b border-zinc-200 bg-zinc-50 text-xs text-zinc-500">
              <th className="px-3 py-2 text-right font-medium">التاريخ</th>
              <th className="px-3 py-2 text-right font-medium">السبب</th>
              <th className="px-3 py-2 text-right font-medium">المدة</th>
              <th className="px-3 py-2 text-left font-medium">المبلغ</th>
              <th className="px-3 py-2 text-right font-medium">الفاتورة</th>
              <th className="px-3 py-2 text-right font-medium">إجراء</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {rows.map((row) => (
              <tr key={row.id} className="text-zinc-700">
                <td className="whitespace-nowrap px-3 py-2">
                  {new Date(row.createdAt).toLocaleDateString('en-GB')}
                  {row.byName && (
                    <div className="text-[11px] text-zinc-400">{row.byName}</div>
                  )}
                </td>
                <td className="px-3 py-2">
                  <div className="font-semibold">{manualRenewalReasonLabel(row.reason)}</div>
                  {row.note && (
                    <div className="max-w-[180px] truncate text-[11px] text-zinc-400" title={row.note}>
                      {row.note}
                    </div>
                  )}
                </td>
                <td className="whitespace-nowrap px-3 py-2">{row.durationMonths} شهر</td>
                <td className="whitespace-nowrap px-3 py-2 text-left tabular-nums">
                  {row.paid ? (
                    <span className="font-medium text-emerald-700">
                      {row.amount.toLocaleString()} د.ع
                    </span>
                  ) : (
                    <span className="text-zinc-400">بدون دفع</span>
                  )}
                </td>
                <td className="px-3 py-2">
                  {row.invoice?.url ? (
                    <a
                      href={row.invoice.url}
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium text-zinc-700 underline"
                    >
                      عرض
                    </a>
                  ) : (
                    <span className="text-zinc-300">—</span>
                  )}
                </td>
                <td className="px-3 py-2">
                  <button
                    type="button"
                    onClick={() => {
                      setUndoError('');
                      setUndoing(row);
                    }}
                    className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-xl border border-zinc-200 bg-white px-2.5 text-xs font-medium text-red-600 transition hover:bg-red-50"
                  >
                    <Undo2 className="size-3.5" strokeWidth={1.75} />
                    إلغاء التجديد
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {undoing && (
        <ConfirmDeleteModal
          title="إلغاء هذا التجديد؟"
          description={`يُحذف التجديد${undoing.paid ? ` ودفعته (${undoing.amount.toLocaleString('en-US')} د.ع) من الحسابات المالية` : ''}، ويرجع تاريخ انتهاء الاشتراك ${undoing.durationMonths} شهر إلى الوراء.`}
          confirmLabel="إلغاء التجديد"
          onClose={() => setUndoing(null)}
          onConfirm={async () => {
            try {
              await systemSubscriptionsService.undoManualRenewal(undoing.id);
              setUndoing(null);
              setRows((current) => current?.filter((r) => r.id !== undoing.id) ?? null);
              await onChanged?.();
            } catch (err) {
              setUndoing(null);
              setUndoError(apiErrorMessage(err, 'تعذر إلغاء التجديد.'));
            }
          }}
        />
      )}
    </div>
  );
};

const PROVIDER_LABEL: Record<RecentGatewayPayment['provider'], string> = {
  ZAIN_CASH: 'زين كاش',
  QI_CARD: 'كي كارد',
};

/**
 * Shown at the top of the renew drawer when the merchant already paid (or is
 * paying) through a gateway in the last 3 days: that payment renews the store
 * by itself, so a manual renewal on top would give a second term.
 */
const RecentPaymentsWarning = ({ payments }: { payments: RecentGatewayPayment[] }) => (
  <div className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-900">
    <p className="text-sm font-medium">التاجر دفع أو يدفع عبر بوابة الدفع</p>
    <p className="mt-1 text-xs text-amber-800">
      هذه الدفعة تجدّد الاشتراك تلقائياً. تأكد أنك لا تجدّد نفس المدة مرتين.
    </p>
    <ul className="mt-3 space-y-1.5 text-xs">
      {payments.map((p) => (
        <li key={p.id} className="flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className={p.status === 'PAID' ? 'size-1.5 rounded-full bg-emerald-500' : 'size-1.5 rounded-full bg-amber-500'} />
            {PROVIDER_LABEL[p.provider] ?? p.provider} · {p.status === 'PAID' ? 'مدفوع' : 'قيد الانتظار'} · {p.durationMonths} شهر
          </span>
          <span className="shrink-0 tabular-nums">
            {p.amount.toLocaleString('en-US')} د.ع
            <span className="text-amber-700"> · </span>
            <bdi>{new Date(p.paidAt ?? p.createdAt).toLocaleDateString('en-GB')}</bdi>
          </span>
        </li>
      ))}
    </ul>
  </div>
);
