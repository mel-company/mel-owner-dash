import { HugeiconsIcon } from '@hugeicons/react';
import { PLAN_ICONS, planIconFor } from '@/lib/planIcons';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowDown, ArrowUp, CheckCircle, Crown, Eye, EyeOff, Pencil, Plus, RotateCcw, Trash2, Repeat } from 'lucide-react';
import {
  CUSTOM_LINE_PREFIX,
  MAX_CUSTOM_LINES,
  cardLineItems,
  cardLines,
  configFromItems,
  missingPlaceholders,
  type CardLineItem,
  type PlanCardLinesConfig,
} from '@/lib/planCardLines';
import {
  AlertMessage,
  ConfirmDeleteModal,
  SwitchField,
  DrawerFooter,
  DrawerForm,
  FormField,
  LoadingState,
  PageHeader,
  PrimaryActionButton,
  SearchFiltersBar,
  SideDrawer,
  StatStrip,
  StatusPill,
  TableShell,
  TextAreaField,
  EmptyState,
} from '@/components/dashboard';
import {
  plansService,
  type EditorPricing,
  type Plan,
  type PlanPayload,
} from '../services/plansService';
import { systemSubscriptionsService, type Subscription } from '../services/systemSubscriptionsService';
import { partnersService } from '../services/partnersService';
import { renderText } from '@/utils/renderText';
import {
  subscriptionStatusLabel,
  subscriptionStatusTone,
} from '@/utils/subscriptionStatus';

/**
 * The defaults a new plan starts from — Basic's shape, so an operator adjusts
 * rather than discovers that everything fell to a schema default.
 *
 * This used to carry only the six fields the form showed, and `featureIds` was
 * absent entirely, which is what made `create` reject any feature text: the
 * server reads `featureIds ?? features`, so the free-text names were validated as
 * uuids.
 */
const defaultPlanForm: PlanPayload = {
  name: '',
  description: '',
  monthly_price: 0,
  enabled: true,
  most_popular: false,
  icon: null,
  code: '',
  max_users: 1,
  ai_store_credits: 0,
  ai_editor_credits: 0,
  has_mobile_app: false,
  has_ai_editor: false,
  has_pos: false,
  is_free: false,
  order_number: null,
  promo_enabled: true,
  promo_free_months: 1,
  promo_discount_months: 0,
  promo_discount_percent: 0,
  quarterly_discount_percent: 10,
  yearly_discount_percent: 25,
  max_products: 50,
  max_categories: 10,
  max_category_groups: 5,
  max_coupons: 5,
  max_monthly_orders: 50,
  ai_store_trial: 1,
  ai_editor_trial: 5,
  has_social_pixels: false,
  has_custom_domain: false,
  has_online_payment: true,
  has_courier_integrations: true,
  has_advanced_stats: true,
  featureIds: [],
  moduleIds: [],
};

const PLAN_FORM_TABS = [
  { key: 'basics', label: 'الأساسيات' },
  { key: 'pricing', label: 'السعر والعروض' },
  { key: 'limits', label: 'الحدود' },
  { key: 'features', label: 'الذكاء والمزايا' },
  { key: 'lines', label: 'سطور البطاقة' },
] as const;

type PlanFormTab = (typeof PLAN_FORM_TABS)[number]['key'];

/** The intro offer is on exactly when it gives something: a free month or a discount. */
const withPromo = (form: PlanPayload): PlanPayload => ({
  ...form,
  promo_enabled:
    (form.promo_free_months ?? 0) > 0 ||
    ((form.promo_discount_months ?? 0) > 0 && (form.promo_discount_percent ?? 0) > 0),
});

/** The capped resources, in the order the form and the card list them. Empty is unlimited. */
const LIMIT_FIELDS = [
  { key: 'max_products', label: 'أقصى عدد للمنتجات', short: 'منتج' },
  { key: 'max_categories', label: 'أقصى عدد للأقسام', short: 'قسم' },
  { key: 'max_category_groups', label: 'أقصى عدد لمجموعات الأقسام', short: 'مجموعة أقسام' },
  { key: 'max_coupons', label: 'أقصى عدد للكوبونات', short: 'كوبون' },
  { key: 'max_monthly_orders', label: 'الطلبات شهرياً', short: 'طلب شهرياً' },
] as const;

type LimitKey = (typeof LIMIT_FIELDS)[number]['key'];

/** A cap as typed: blank or negative means unlimited. */
const parseLimit = (value: string): number | null => {
  if (value.trim() === '') return null;
  const n = Math.floor(Number(value));
  return Number.isFinite(n) && n >= 0 ? n : null;
};

const SubscriptionPlans = () => {
  const navigate = useNavigate();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [subscriptionTotal, setSubscriptionTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [showDrawer, setShowDrawer] = useState(false);
  const [editingPlan, setEditingPlan] = useState<Plan | null>(null);
  const [planToDelete, setPlanToDelete] = useState<Plan | null>(null);
  const [formData, setFormData] = useState<PlanPayload>(defaultPlanForm);
  const [formTab, setFormTab] = useState<PlanFormTab>('basics');

  useEffect(() => {
    loadData();
  }, []);

  /** The trial's length, which «شركاء ميل» › السياسة owns; null when unreadable. */
  const [trialDays, setTrialDays] = useState<number | null>(null);
  useEffect(() => {
    partnersService
      .policies()
      .then((list) => {
        const standard = list.find((p) => p.code === 'STANDARD');
        setTrialDays(standard?.current?.values.trialDays ?? null);
      })
      .catch(() => undefined);
  }, []);

  /**
   * Each request settles on its own. With `Promise.all`, one failing endpoint
   * (the plans query, when the server is ahead of its database) blanked the
   * subscriptions that had loaded fine.
   */
  const loadData = async () => {
    try {
      setLoading(true);
      setError('');
      const [plansRes, subsRes] = await Promise.allSettled([
        plansService.getAllPlans(),
        systemSubscriptionsService.getAllSubscriptions({ page: 1, limit: 10 }),
      ]);
      if (plansRes.status === 'fulfilled') setPlans(plansRes.value.data || []);
      if (subsRes.status === 'fulfilled') {
        setSubscriptions(subsRes.value?.data || []);
        setSubscriptionTotal(subsRes.value?.total || 0);
      }

      const failed = [
        plansRes.status === 'rejected' && 'الباقات',
        subsRes.status === 'rejected' && 'الاشتراكات',
      ].filter(Boolean);
      if (failed.length) {
        setError(`فشل في جلب ${failed.join(' و')}. حاول مرة أخرى بعد قليل.`);
        [plansRes, subsRes].forEach((result) => {
          if (result.status === 'rejected') console.error('Error loading plans page:', result.reason);
        });
      }
    } finally {
      setLoading(false);
    }
  };

  const filteredPlans = useMemo(() => plans.filter((plan) => {
    const text = [renderText(plan.name), renderText(plan.description)].join(' ').toLowerCase();
    return text.includes(search.toLowerCase());
  }), [plans, search]);

  const openCreateDrawer = () => {
    setEditingPlan(null);
    setFormData(defaultPlanForm);
    setFormTab('basics');
    setShowDrawer(true);
  };

  const openEditDrawer = (plan: Plan) => {
    setEditingPlan(plan);
    setFormData({
      name: renderText(plan.name),
      description: renderText(plan.description),
      monthly_price: plan.monthly_price || 0,
      enabled: plan.enabled,
      most_popular: plan.most_popular,
      icon: plan.icon ?? null,
      code: plan.code ?? '',
      max_users: plan.max_users ?? 1,
      ai_store_credits: plan.ai_store_credits ?? 0,
      ai_editor_credits: plan.ai_editor_credits ?? 0,
      has_mobile_app: plan.has_mobile_app ?? false,
      has_ai_editor: plan.has_ai_editor ?? false,
      has_pos: plan.has_pos ?? false,
      is_free: plan.is_free ?? false,
      order_number: plan.order_number ?? null,
      promo_enabled: plan.promo_enabled ?? true,
      promo_free_months: plan.promo_free_months ?? 1,
      promo_discount_months: plan.promo_discount_months ?? 6,
      promo_discount_percent: plan.promo_discount_percent ?? 50,
      quarterly_discount_percent: plan.quarterly_discount_percent ?? 10,
      yearly_discount_percent: plan.yearly_discount_percent ?? 25,
      // `undefined` (server older than the columns) reads as unlimited, which is
      // what those plans were.
      max_products: plan.max_products ?? null,
      max_categories: plan.max_categories ?? null,
      max_category_groups: plan.max_category_groups ?? null,
      max_coupons: plan.max_coupons ?? null,
      max_monthly_orders: plan.max_monthly_orders ?? null,
      ai_store_trial: plan.ai_store_trial ?? 0,
      ai_editor_trial: plan.ai_editor_trial ?? 0,
      has_social_pixels: plan.has_social_pixels ?? false,
      has_custom_domain: plan.has_custom_domain ?? false,
      // Absent on a server older than the columns, whose default is on.
      has_online_payment: plan.has_online_payment ?? true,
      has_courier_integrations: plan.has_courier_integrations ?? true,
      has_advanced_stats: plan.has_advanced_stats ?? true,
      featureIds: plan.features?.map((item) => item.feature.id) || [],
      // `item.module.id`, not `item.id`: the server wraps each module in a join
      // row, exactly as it does features one line above. Reading the wrapper
      // produced `[undefined]`, so a plan with any module attached could not be
      // saved again.
      moduleIds: plan.modules?.map((item) => item.module.id) || [],
      card_lines_config: configFromItems(plan.card_line_items),
    });
    setFormTab('basics');
    setShowDrawer(true);
  };

  const closeDrawer = () => {
    setShowDrawer(false);
    setEditingPlan(null);
    setFormData(defaultPlanForm);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const brokenLine = cardLineItems(formData, formData.card_lines_config).find(
      (item) => missingPlaceholders(item).length,
    );
    if (brokenLine) {
      setError(`سطر «${brokenLine.title}» يجب أن يحتوي ${missingPlaceholders(brokenLine).join(' و')} حتى يبقى الرقم مطابقاً للباقة`);
      setFormTab('lines');
      return;
    }
    // The yearly price is the server's to work out from the monthly price and
    // the yearly discount; sending a stale one would only be ignored.
    const payload: PlanPayload = {
      ...formData,
      yearly_price: undefined,
      // Empty means "no machine key", which the column allows. Sending '' would
      // claim the unique index for the empty string and block the next plan.
      code: formData.code?.trim() ? formData.code.trim() : null,
      order_number:
        formData.order_number === null || Number.isNaN(formData.order_number)
          ? null
          : Number(formData.order_number),
    };

    try {
      setError('');
      if (editingPlan) {
        await plansService.updatePlan(editingPlan.id, payload);
      } else {
        await plansService.createPlan(payload);
      }
      closeDrawer();
      loadData();
    } catch (err) {
      // The server's own message, which says *what* was wrong. The generic line
      // this replaces hid "One or more feature IDs are invalid" — the error the
      // old free-text fields produced every time.
      const detail = (err as { response?: { data?: { message?: string | string[] } } })
        ?.response?.data?.message;
      setError(
        [
          editingPlan ? 'فشل في تحديث الباقة.' : 'فشل في إنشاء الباقة.',
          Array.isArray(detail) ? detail.join(' — ') : detail,
        ]
          .filter(Boolean)
          .join(' '),
      );
      console.error('Error saving plan:', err);
    }
  };

  const handleDeletePlan = async () => {
    if (!planToDelete) return;
    try {
      setError('');
      await plansService.deletePlan(planToDelete.id);
      setPlanToDelete(null);
      loadData();
    } catch (err) {
      setError('فشل في حذف الباقة.');
      console.error('Error deleting plan:', err);
    }
  };

  if (loading) return <LoadingState />;

  return (
    <div className="page-shell text-right" dir="rtl">
      <PageHeader
        title="باقات الاشتراك"
        description={<>عدد الباقات <span className="font-semibold text-ink">{plans.length}</span> · عدد الاشتراكات <span className="font-semibold text-ink">{subscriptionTotal}</span></>}
        icon={<Crown className="h-6 w-6" />}
        action={<PrimaryActionButton onClick={openCreateDrawer}>إضافة باقة<Plus className="h-4 w-4" /></PrimaryActionButton>}
      />

      {error && <AlertMessage>{error}</AlertMessage>}

      <StatStrip
        cols={4}
        items={[
          { label: 'إجمالي الباقات', value: plans.length.toLocaleString('en-US') },
          { label: 'الباقات المفعلة', value: plans.filter((plan) => plan.enabled).length.toLocaleString('en-US') },
          { label: 'الأكثر شيوعاً', value: plans.filter((plan) => plan.most_popular).length.toLocaleString('en-US') },
          { label: 'الاشتراكات', value: subscriptionTotal.toLocaleString('en-US') },
        ]}
      />

      <EditorCreditValue />

      <SearchFiltersBar search={search} onSearchChange={setSearch} placeholder="ابحث عن باقة" />

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
        {filteredPlans.map((plan) => (
          <PlanCard key={plan.id} plan={plan} onEdit={openEditDrawer} onDelete={setPlanToDelete} />
        ))}
      </div>

      {/* The table had no heading, so on desktop it read as part of the plan
          grid. It shows the latest page only; the full list lives on its own
          screen. */}
      <div className="flex items-center justify-between gap-3 pt-2">
        <h2 className="text-lg font-semibold text-zinc-950">أحدث الاشتراكات</h2>
        <button
          type="button"
          onClick={() => navigate('/dashboard/subscriptions')}
          className="rounded-xl bg-zinc-100 px-4 py-2 text-sm font-semibold text-ink"
        >
          عرض الكل
        </button>
      </div>

      <TableShell>
        <table className="w-full min-w-[640px]">
          <thead>
            <tr className="border-b border-zinc-100 bg-zinc-50/60 text-sm text-zinc-700">
              <th className="px-5 py-5 text-right">المتجر</th>
              <th className="px-5 py-5 text-right">الخطة</th>
              <th className="px-5 py-5 text-right">الحالة</th>
              <th className="px-5 py-5 text-right">إجراء</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {subscriptions.map((sub) => (
              <tr key={sub.id} className="text-sm text-zinc-700 transition hover:bg-zinc-50/70">
                {/* `.name`, not `renderText(sub.store)` — that only printed the
                    right thing by accident, via renderText's object fallback. */}
                <td className="px-5 py-4 font-semibold text-zinc-950">{sub.store?.name || '—'}</td>
                <td className="px-5 py-4 font-medium text-zinc-600">{sub.plan?.name || '—'}</td>
                <td className="px-5 py-4">
                  <StatusPill tone={subscriptionStatusTone(sub.status)}>
                    {subscriptionStatusLabel(sub.status)}
                  </StatusPill>
                </td>
                {/* Had no onClick at all. */}
                <td className="px-5 py-4">
                  <button
                    type="button"
                    onClick={() => navigate(`/dashboard/stores/${sub.storeId}`)}
                    className="h-7 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                  >
                    عرض
                  </button>
                </td>
              </tr>
            ))}
            {subscriptions.length === 0 && (
              <tr>
                <td colSpan={4} className="p-0"><EmptyState kind="list" icon={Repeat} title="لا توجد اشتراكات" /></td>
              </tr>
            )}
          </tbody>
        </table>
      </TableShell>

      {showDrawer && (
        <DrawerForm onSubmit={handleSubmit}>
          <SideDrawer
            title={editingPlan ? 'تعديل الباقة' : 'إضافة باقة'}
            icon={<Crown className="h-6 w-6" />}
            onClose={closeDrawer}
            footer={<DrawerFooter onCancel={closeDrawer} submitLabel={editingPlan ? 'حفظ التغييرات' : 'إضافة الباقة'} />}
          >
            {/* One tab at a time: the form had some forty inputs and four help
                boxes in one column. Only name and price are required, and both
                sit on the first tab, so a hidden tab never blocks saving.
                Sticky, on a white band, so the tabs stay in reach on a long tab. */}
            <div className="sticky top-0 z-10 bg-white pb-5">
              <div role="tablist" className="flex gap-1 overflow-x-auto rounded-2xl bg-zinc-100 p-1">
                {PLAN_FORM_TABS.map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={formTab === tab.key}
                    onClick={() => setFormTab(tab.key)}
                    className={`shrink-0 rounded-xl px-4 py-2 text-sm font-semibold transition ${
                      formTab === tab.key ? 'bg-white text-brand-600 shadow-sm' : 'text-zinc-500 hover:text-zinc-800'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {formTab === 'basics' && (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <FormField label="اسم الباقة" value={formData.name} required onChange={(value) => setFormData((current) => ({ ...current, name: value }))} />
                <FormField label="السعر الشهري (د.ع)" type="number" value={formData.monthly_price} required onChange={(value) => setFormData((current) => ({ ...current, monthly_price: Number(value) }))} />
                <SwitchField
                  label="الباقة مفعلة"
                  checked={formData.enabled}
                  onChange={(checked) => setFormData((current) => ({ ...current, enabled: checked }))}
                />
                <SwitchField
                  label="الأكثر شيوعاً"
                  checked={formData.most_popular}
                  onChange={(checked) => setFormData((current) => ({ ...current, most_popular: checked }))}
                />
                <SwitchField
                  label="باقة مجانية (بدون دفع)"
                  checked={formData.is_free}
                  onChange={(checked) => setFormData((current) => ({ ...current, is_free: checked }))}
                />
                <FormField
                  label="ترتيب الظهور في صفحة الباقات"
                  type="number"
                  value={formData.order_number ?? ''}
                  onChange={(value) => setFormData((current) => ({ ...current, order_number: value === '' ? null : Number(value) }))}
                />
                <div className="md:col-span-2">
                  <p className="mb-2 text-sm font-medium text-zinc-700">أيقونة الباقة</p>
                  <div role="radiogroup" aria-label="أيقونة الباقة" className="flex flex-wrap gap-2">
                    {PLAN_ICONS.map((entry) => {
                      const picked = formData.icon === entry.key;
                      return (
                        <button
                          key={entry.key}
                          type="button"
                          role="radio"
                          aria-checked={picked}
                          aria-label={entry.label}
                          title={entry.label}
                          onClick={() =>
                            setFormData((current) => ({ ...current, icon: picked ? null : entry.key }))
                          }
                          className={`grid size-10 place-items-center rounded-xl border transition ${
                            picked
                              ? 'border-ink bg-zinc-100 text-ink'
                              : 'border-zinc-200 text-zinc-500 hover:border-zinc-300 hover:text-zinc-800'
                          }`}
                        >
                          <HugeiconsIcon icon={entry.icon} size={18} strokeWidth={1.75} />
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-1.5 text-xs text-zinc-400">تظهر على بطاقة الباقة في الموقع ولوحة التاجر.</p>
                </div>
                {/* The machine code (BASIC / PLUS / GO) and the legacy feature
                    and module rows are not on the form: they confused more than
                    they set. Editing keeps whatever the plan already has. */}
                <div className="md:col-span-2">
                  <TextAreaField label="الوصف" value={formData.description} rows={3} onChange={(value) => setFormData((current) => ({ ...current, description: value }))} />
                </div>
              </div>
            )}

            {formTab === 'pricing' && (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                {/* Picking a free month or a discount switches the offer on;
                    clearing both switches it off. The server grants nothing
                    while it is off. A plan saved with more free months keeps
                    that number as its own option. */}
                {/* The trial's length in days is set in «شركاء ميل» › السياسة
                    (15 by default); this switch only turns it on per plan. */}
                <SwitchField
                  label={trialDays != null ? `تجربة مجانية (${trialDays} يوماً، من سياسة الشركاء)` : 'تجربة مجانية (مدتها في سياسة الشركاء)'}
                  checked={formData.promo_enabled && formData.promo_free_months > 0}
                  onChange={(checked) =>
                    setFormData((current) =>
                      withPromo({
                        ...current,
                        // Keeps a count above one that was saved before.
                        promo_free_months: checked ? Math.max(1, current.promo_free_months) : 0,
                      }),
                    )
                  }
                />
                <div className="hidden md:block" />
                <FormField
                  label="خصم للمشتركين الجدد %"
                  type="number"
                  value={formData.promo_discount_percent}
                  onChange={(value) => setFormData((current) => withPromo({ ...current, promo_discount_percent: Number(value) }))}
                />
                <FormField
                  label="مدة الخصم (أشهر)"
                  type="number"
                  value={formData.promo_discount_months}
                  onChange={(value) => setFormData((current) => withPromo({ ...current, promo_discount_months: Number(value) }))}
                />
                <FormField
                  label="خصم 3 أشهر %"
                  type="number"
                  value={formData.quarterly_discount_percent}
                  onChange={(value) => setFormData((current) => ({ ...current, quarterly_discount_percent: Number(value) }))}
                />
                <FormField
                  label="خصم السنة %"
                  type="number"
                  value={formData.yearly_discount_percent}
                  onChange={(value) => setFormData((current) => ({ ...current, yearly_discount_percent: Number(value) }))}
                />
                <p className="md:col-span-2 text-xs text-zinc-500">
                  {`3 أشهر: ${periodPrice(formData.monthly_price, 3, formData.quarterly_discount_percent).toLocaleString('en-US')} د.ع · سنة: ${periodPrice(formData.monthly_price, 12, formData.yearly_discount_percent).toLocaleString('en-US')} د.ع`}
                </p>
              </div>
            )}

            {formTab === 'limits' && (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <p className="md:col-span-2 text-xs text-zinc-500">اترك الحقل فارغاً ليكون بلا حدود.</p>
                {LIMIT_FIELDS.map((field) => (
                  <FormField
                    key={field.key}
                    label={field.label}
                    type="number"
                    value={formData[field.key] ?? ''}
                    placeholder="بلا حدود"
                    onChange={(value) => setFormData((current) => ({ ...current, [field.key]: parseLimit(value) }))}
                  />
                ))}
                <FormField
                  label="عدد المستخدمين"
                  type="number"
                  value={formData.max_users}
                  onChange={(value) => setFormData((current) => ({ ...current, max_users: Number(value) }))}
                />
              </div>
            )}

            {formTab === 'lines' && (
              <CardLinesEditor
                plan={formData}
                config={formData.card_lines_config ?? {}}
                onChange={(config) => setFormData((current) => ({ ...current, card_lines_config: config }))}
              />
            )}

            {formTab === 'features' && (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <FormField
                  label="متاجر بالذكاء الاصطناعي شهرياً"
                  type="number"
                  value={formData.ai_store_credits}
                  onChange={(value) => setFormData((current) => ({ ...current, ai_store_credits: Number(value) }))}
                />
                <FormField
                  label="تجربة مجانية (متاجر، مرة واحدة)"
                  type="number"
                  value={formData.ai_store_trial}
                  onChange={(value) => setFormData((current) => ({ ...current, ai_store_trial: Number(value) }))}
                />
                <SwitchField
                  label="مساعد المحرر الذكي"
                  checked={formData.has_ai_editor}
                  onChange={(checked) => setFormData((current) => ({ ...current, has_ai_editor: checked }))}
                />
                <FormField
                  label="رصيد المساعد شهرياً"
                  type="number"
                  value={formData.ai_editor_credits}
                  onChange={(value) => setFormData((current) => ({ ...current, ai_editor_credits: Number(value) }))}
                />
                <FormField
                  label="تجربة مجانية (رسائل، مرة واحدة)"
                  type="number"
                  value={formData.ai_editor_trial}
                  onChange={(value) => setFormData((current) => ({ ...current, ai_editor_trial: Number(value) }))}
                />
                <div className="hidden md:block" />
                <SwitchField
                  label="بكسلات الإعلانات"
                  checked={formData.has_social_pixels}
                  onChange={(checked) => setFormData((current) => ({ ...current, has_social_pixels: checked }))}
                />
                <SwitchField
                  label="ربط نطاق خاص"
                  checked={formData.has_custom_domain}
                  onChange={(checked) => setFormData((current) => ({ ...current, has_custom_domain: checked }))}
                />
                <SwitchField
                  label="تطبيق الهاتف"
                  checked={formData.has_mobile_app}
                  onChange={(checked) => setFormData((current) => ({ ...current, has_mobile_app: checked }))}
                />
                <SwitchField
                  label="نقطة البيع POS"
                  checked={formData.has_pos}
                  onChange={(checked) => setFormData((current) => ({ ...current, has_pos: checked }))}
                />
                <SwitchField
                  label="الدفع الإلكتروني"
                  checked={formData.has_online_payment}
                  onChange={(checked) => setFormData((current) => ({ ...current, has_online_payment: checked }))}
                />
                <SwitchField
                  label="ربط شركات الشحن"
                  checked={formData.has_courier_integrations}
                  onChange={(checked) => setFormData((current) => ({ ...current, has_courier_integrations: checked }))}
                />
                <SwitchField
                  label="الإحصائيات المتقدمة"
                  checked={formData.has_advanced_stats}
                  onChange={(checked) => setFormData((current) => ({ ...current, has_advanced_stats: checked }))}
                />
              </div>
            )}

          </SideDrawer>
        </DrawerForm>
      )}

      {planToDelete && (
        <ConfirmDeleteModal
          title="هل أنت متأكد من حذف الباقة؟"
          description={`سيتم حذف ${renderText(planToDelete.name)} من قائمة الباقات.`}
          confirmLabel="حذف الباقة"
          onClose={() => setPlanToDelete(null)}
          onConfirm={handleDeletePlan}
          preview={<div className="rounded-3xl bg-white p-6 shadow-sm"><Crown className="mx-auto mb-4 h-12 w-12 text-red-500" /><p className="text-xl font-semibold text-zinc-950">{renderText(planToDelete.name)}</p></div>}
        />
      )}
    </div>
  );
};

/**
 * The plan card lines. Built-in lines are read from a limit or a switch the
 * backend enforces: the operator rewords, removes and orders them, and `{n}`
 * stands for the plan's real number, so a changed limit changes its line too.
 * Lines the operator adds are text only; nothing enforces them.
 */
const CardLinesEditor = ({
  plan,
  config,
  onChange,
}: {
  plan: PlanPayload;
  config: PlanCardLinesConfig;
  onChange: (config: PlanCardLinesConfig) => void;
}) => {
  const items = cardLineItems(plan, config);
  // A number line stays in the list when hidden (it only stops showing on the
  // card); any other built-in line, once deleted, waits in «سطور محذوفة».
  const shown = items.filter((item) => !item.hidden || item.dynamic);
  const removed = items.filter((item) => item.hidden && !item.dynamic);
  const custom = config.custom ?? [];

  const setLine = (key: string, patch: { label?: string; hidden?: boolean }) => {
    const current = config.lines?.[key] ?? {};
    const next = { ...current, ...patch };
    if (next.label === undefined) delete next.label;
    if (!next.hidden) delete next.hidden;
    const lines = { ...config.lines };
    if (Object.keys(next).length) lines[key] = next;
    else delete lines[key];
    onChange({ ...config, lines });
  };
  const customId = (item: CardLineItem) => item.key.slice(CUSTOM_LINE_PREFIX.length);
  const setLabel = (item: CardLineItem, label: string) => {
    if (!item.custom) {
      setLine(item.key, { label: label === item.default_template ? undefined : label });
      return;
    }
    onChange({
      ...config,
      custom: custom.map((line) => (line.id === customId(item) ? { ...line, label } : line)),
    });
  };
  const remove = (item: CardLineItem) => {
    if (!item.custom) {
      setLine(item.key, { hidden: true });
      return;
    }
    onChange({
      ...config,
      custom: custom.filter((line) => line.id !== customId(item)),
      order: (config.order ?? []).filter((key) => key !== item.key),
    });
  };
  const move = (index: number, by: -1 | 1) => {
    const order = shown.map((item) => item.key);
    const target = index + by;
    if (target < 0 || target >= order.length) return;
    [order[index], order[target]] = [order[target], order[index]];
    onChange({ ...config, order: [...order, ...removed.map((item) => item.key)] });
  };
  const addCustom = () => {
    let n = custom.length + 1;
    while (custom.some((line) => line.id === `c${n}`)) n += 1;
    const id = `c${n}`;
    onChange({
      ...config,
      custom: [...custom, { id, label: '' }],
      order: [...shown.map((item) => item.key), `${CUSTOM_LINE_PREFIX}${id}`, ...removed.map((item) => item.key)],
    });
  };

  return (
    <div className="space-y-3">
      <p className="text-xs text-zinc-400">
        السطور الأساسية مأخوذة من حدود ومزايا الباقة. اكتب {'{n}'} مكان الرقم ليبقى مطابقاً للباقة.
      </p>
      <ul className="space-y-2">
        {shown.map((item, index) => (
          <CardLineRow
            key={item.key}
            item={item}
            first={index === 0}
            last={index === shown.length - 1}
            onMove={(by) => move(index, by)}
            onLabel={(label) => setLabel(item, label)}
            onRemove={() => remove(item)}
            onHidden={(hidden) => setLine(item.key, { hidden })}
          />
        ))}
      </ul>
      <button
        type="button"
        onClick={addCustom}
        disabled={custom.length >= MAX_CUSTOM_LINES}
        className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-300 text-sm font-semibold text-brand-600 transition hover:bg-zinc-100 disabled:opacity-40"
      >
        <Plus className="h-4 w-4" />
        إضافة سطر
      </button>
      {removed.length > 0 && (
        <div className="rounded-xl bg-zinc-50 p-3">
          <p className="mb-2 text-xs text-zinc-500">سطور محذوفة</p>
          <div className="flex flex-wrap gap-2">
            {removed.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setLine(item.key, { hidden: false })}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-medium text-zinc-600 ring-1 ring-zinc-200 transition hover:text-brand-600 hover:ring-zinc-200"
              >
                <Plus className="h-3.5 w-3.5" />
                {item.text}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

const CardLineRow = ({
  item,
  first,
  last,
  onMove,
  onLabel,
  onRemove,
  onHidden,
}: {
  item: CardLineItem;
  first: boolean;
  last: boolean;
  onMove: (by: -1 | 1) => void;
  onLabel: (label: string) => void;
  onRemove: () => void;
  onHidden: (hidden: boolean) => void;
}) => {
  const missing = missingPlaceholders(item);
  const iconButton = 'grid h-8 w-8 shrink-0 place-items-center rounded-lg text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700 disabled:opacity-30';
  return (
    <li className={`rounded-xl border p-3 ${item.hidden ? 'border-dashed border-zinc-200 bg-zinc-50 opacity-60' : 'border-zinc-200 bg-white'}`}>
      <div className="mb-2 flex items-center gap-1">
        <span className="min-w-0 flex-1 truncate text-xs text-zinc-500">
          {item.title}
          {item.hidden && <span className="ms-2 rounded-md bg-zinc-200 px-1.5 py-0.5 text-[11px] font-medium text-zinc-500">مخفي</span>}
          {item.custom && <span className="ms-2 rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-600">نص فقط</span>}
        </span>
        <button type="button" className={iconButton} disabled={first} onClick={() => onMove(-1)} aria-label="للأعلى"><ArrowUp className="h-4 w-4" /></button>
        <button type="button" className={iconButton} disabled={last} onClick={() => onMove(1)} aria-label="للأسفل"><ArrowDown className="h-4 w-4" /></button>
        {!item.custom && item.template !== item.default_template && (
          <button type="button" className={iconButton} onClick={() => onLabel(item.default_template)} aria-label="النص الأصلي"><RotateCcw className="h-4 w-4" /></button>
        )}
        {item.dynamic ? (
          <button
            type="button"
            className={`${iconButton} ${item.hidden ? '' : 'text-brand-600'}`}
            onClick={() => onHidden(!item.hidden)}
            aria-label={item.hidden ? 'إظهار' : 'إخفاء'}
          >
            {item.hidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        ) : (
          <button type="button" className={`${iconButton} hover:bg-red-50 hover:text-red-500`} onClick={onRemove} aria-label="حذف"><Trash2 className="h-4 w-4" /></button>
        )}
      </div>
      <input
        value={item.template}
        onChange={(event) => onLabel(event.target.value)}
        maxLength={120}
        placeholder={item.custom ? 'مثال: دعم فني عبر واتساب' : undefined}
        autoFocus={item.custom && !item.template}
        className={`h-10 w-full rounded-lg border bg-white px-3 text-sm font-semibold text-zinc-700 outline-none focus:border-zinc-300 ${missing.length ? 'border-red-300' : 'border-zinc-200'}`}
      />
      {missing.length ? (
        <p className="mt-1.5 text-xs font-medium text-red-500">أضف {missing.join(' و')} ليظهر رقم الباقة</p>
      ) : (
        item.text !== item.template && (
          <p className="mt-1.5 flex items-center gap-1.5 text-xs text-zinc-400">
            <CheckCircle className="h-3.5 w-3.5 text-emerald-500" />
            {item.text}
          </p>
        )
      )}
    </li>
  );
};

/**
 * The page is RTL, so the card is laid out from the right: icon first, then the
 * text, and every row starts at the right edge. It was written LTR-first
 * (`justify-end`, icon after the text), which in RTL pushed the header, badges
 * and feature list to the *left* edge of the card while the price block stayed
 * right-aligned — most visible on a plan with a short name.
 */
const PlanCard = ({ plan, onEdit, onDelete }: { plan: Plan; onEdit: (plan: Plan) => void; onDelete: (plan: Plan) => void }) => (
  <div className="flex h-full flex-col rounded-2xl border border-zinc-200/80 bg-white p-5 text-right transition hover:border-zinc-300">
    <div className="mb-5 flex items-start gap-3">
      <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-zinc-100 text-zinc-500">
        {planIconFor(plan.icon) ? (
          <HugeiconsIcon icon={planIconFor(plan.icon)!} size={16} strokeWidth={1.75} />
        ) : (
          <Crown className="h-4 w-4" strokeWidth={1.75} />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <h2 className="min-w-0 truncate text-base font-semibold text-ink">{renderText(plan.name)}</h2>
          {plan.most_popular && (
            <span className="shrink-0 rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-medium text-brand-700">الأكثر شيوعاً</span>
          )}
        </div>
        {renderText(plan.description) ? (
          <p className="mt-1 line-clamp-2 text-sm text-zinc-400">{renderText(plan.description)}</p>
        ) : null}
        {/* The list now includes disabled and free plans, because the one screen
            that can re-enable a plan was reading a feed that hid it. That makes
            saying which is which the card's job — without this, a plan nobody can
            buy looks exactly like a live one. */}
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <StatusPill tone={plan.enabled ? 'green' : 'red'} dot>
            {plan.enabled ? 'مفعلة' : 'معطلة'}
          </StatusPill>
          {plan.code ? <StatusPill tone="violet">{plan.code}</StatusPill> : null}
          {plan.is_free ? <StatusPill tone="blue">مجانية</StatusPill> : null}
        </div>
      </div>
    </div>
    <div className="mb-5 border-y border-zinc-100 py-4">
      <p className="text-xs text-zinc-500">السعر الشهري</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight text-ink tabular-nums">{plan.monthly_price?.toLocaleString('en-US') || 0} <span className="text-sm text-zinc-500">د.ع</span></p>
      <p className="mt-2 text-xs text-zinc-500">
        السنوي: <span className="text-zinc-700">{plan.yearly_price?.toLocaleString('en-US') || 0} د.ع</span>
        {plan.yearly_discount_percent ? ` (خصم ${plan.yearly_discount_percent}%)` : ''}
        {plan.quarterly_discount_percent ? ` · 3 أشهر: خصم ${plan.quarterly_discount_percent}%` : ''}
      </p>
      {(plan.promo_enabled ?? true) && promoText(plan) ? (
        <p className="mt-3 rounded-lg bg-zinc-50 px-3 py-2 text-xs text-zinc-600">
          {`عرض المشتركين الجدد: ${promoText(plan)}`}
        </p>
      ) : null}
    </div>
    <div className="mb-5 flex flex-wrap gap-1.5">
      {LIMIT_FIELDS.map((field) => (
        <span key={field.key} className="rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] text-zinc-600">
          {limitText(plan[field.key as LimitKey], field.short)}
        </span>
      ))}
      {plan.ai_store_trial ? (
        <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] text-zinc-600">{`تجربة ${plan.ai_store_trial} توليد متجر`}</span>
      ) : null}
      {plan.ai_editor_trial ? (
        <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] text-zinc-600">{`تجربة ${plan.ai_editor_trial} رسائل للمساعد`}</span>
      ) : null}
      {plan.has_social_pixels ? <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] text-zinc-600">بكسلات الإعلانات</span> : null}
      {plan.has_custom_domain ? <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] text-zinc-600">نطاق خاص</span> : null}
    </div>
    <ul className="space-y-2">
      {(plan.card_lines ?? cardLines(plan, undefined)).slice(0, 6).map((line, index) => (
        <li key={index} className="flex items-center gap-2 text-[13px] text-zinc-600">
          <CheckCircle className="h-4 w-4 shrink-0 text-zinc-400" strokeWidth={1.75} />
          <span className="min-w-0">{line}</span>
        </li>
      ))}
    </ul>
    {/* `mt-auto`: cards in a row stretch to the tallest, so the buttons line up
        along the bottom instead of floating under a short feature list. */}
    <div className="mt-auto grid grid-cols-[1fr_auto] gap-2 pt-6">
      <button type="button" onClick={() => onEdit(plan)} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-ink text-sm font-medium text-white hover:bg-ink/90 active:scale-[0.97]">
        <Pencil className="h-4 w-4" />
        إدارة الباقة
      </button>
      <button type="button" onClick={() => onDelete(plan)} aria-label="حذف الباقة" className="grid size-10 place-items-center rounded-xl border border-zinc-200 bg-white text-zinc-400 hover:border-red-200 hover:text-red-500"><Trash2 className="h-4 w-4" /></button>
    </div>
  </div>
);

/**
 * What one editor-agent credit is worth. Agent turns are charged by their real
 * model cost, so a plan's monthly credits mean credits × this many dollars of
 * model spend. The last 30 days are shown beside it so a change can be judged
 * before it is saved.
 */
const EditorCreditValue = () => {
  const [pricing, setPricing] = useState<EditorPricing | null>(null);
  const [value, setValue] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    plansService
      .getEditorPricing()
      .then((result) => {
        setPricing(result);
        setValue(String(result.usdPerCredit));
      })
      // Server older than the endpoint: the panel just stays hidden.
      .catch((err) => console.error('Error loading editor pricing:', err));
  }, []);

  if (!pricing) return null;

  const parsed = Number(value);
  const valid = Number.isFinite(parsed) && parsed >= 0.001 && parsed <= 100;
  const avgAtValue = valid && pricing.last30Days.avgCostUsd > 0
    ? Math.max(0.01, Math.round((pricing.last30Days.avgCostUsd / parsed) * 100) / 100)
    : 0;

  const save = async () => {
    if (!valid) return;
    try {
      setSaving(true);
      setMessage('');
      const result = await plansService.updateEditorPricing(parsed);
      setPricing(result);
      setValue(String(result.usdPerCredit));
      setMessage('تم الحفظ');
    } catch (err) {
      setMessage('فشل الحفظ');
      console.error('Error saving editor pricing:', err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 text-right">
      <div className="flex flex-wrap items-end gap-4">
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold text-ink">قيمة رصيد مساعد المحرر</h2>
          <p className="mt-1 text-sm text-zinc-500">
            كل رسالة للمساعد تُخصم حسب تكلفتها الفعلية. الرصيد الواحد يساوي هذا المبلغ من تكلفة النموذج بالدولار.
          </p>
        </div>
        <label className="flex flex-col gap-1 text-sm font-medium text-zinc-600">
          دولار لكل رصيد
          <input
            type="number"
            step="0.001"
            min="0.001"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            className="h-10 w-32 rounded-xl border border-zinc-200 px-3 text-left text-sm text-ink outline-none focus:border-zinc-300 focus:ring-4 focus:ring-zinc-100"
            dir="ltr"
          />
        </label>
        <button
          type="button"
          onClick={save}
          disabled={!valid || saving || parsed === pricing.usdPerCredit}
          className="h-10 rounded-xl bg-ink px-5 text-sm font-medium text-white hover:bg-ink/90 disabled:opacity-40"
        >
          {saving ? 'جارٍ الحفظ…' : 'حفظ'}
        </button>
      </div>
      <table className="mt-5 w-full text-sm">
        <tbody className="divide-y divide-zinc-100">
          <tr>
            <td className="py-2 text-zinc-500">رسائل آخر 30 يوماً</td>
            <td className="py-2 font-semibold text-zinc-950">{pricing.last30Days.turns.toLocaleString('en-US')}</td>
          </tr>
          <tr>
            <td className="py-2 text-zinc-500">متوسط تكلفة الرسالة</td>
            <td className="py-2 font-semibold text-zinc-950" dir="ltr">${pricing.last30Days.avgCostUsd.toFixed(4)}</td>
          </tr>
          <tr>
            <td className="py-2 text-zinc-500">متوسط الخصم لكل رسالة بهذه القيمة</td>
            <td className="py-2 font-semibold text-zinc-950">{avgAtValue ? `${avgAtValue} رصيد` : '—'}</td>
          </tr>
          <tr>
            <td className="py-2 text-zinc-500">القيمة الافتراضية</td>
            <td className="py-2 font-semibold text-zinc-950" dir="ltr">${pricing.defaultUsdPerCredit}</td>
          </tr>
        </tbody>
      </table>
      {message && <p className="mt-3 text-sm font-medium text-zinc-500">{message}</p>}
    </div>
  );
};

/** `months` of `monthly` less `percent`, rounded to the dinar like the server. */
const periodPrice = (monthly: number, months: number, percent: number) =>
  Math.round(((Number(monthly) || 0) * months * (100 - (Number(percent) || 0))) / 100);

const limitText = (limit: number | null | undefined, unit: string) =>
  typeof limit === 'number' ? `${limit.toLocaleString('en-US')} ${unit}` : `${unit} بلا حدود`;

/** The intro offer in words, or '' when it gives nothing. */
const promoText = (plan: Plan) => {
  const free = plan.promo_free_months ?? 0;
  const months = plan.promo_discount_months ?? 0;
  const percent = plan.promo_discount_percent ?? 0;
  const parts = [
    free > 0 ? 'تجربة مجانية' : '',
    months > 0 && percent > 0 ? `خصم ${percent}% لمدة ${months === 1 ? 'شهر' : `${months} أشهر`}` : '',
  ].filter(Boolean);
  return parts.join('، ثم ');
};

export default SubscriptionPlans;
