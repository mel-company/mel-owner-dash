import { Banknote, ShoppingBag, Store, type LucideIcon } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import ReactECharts from 'echarts-for-react';
import type { EChartsOption } from 'echarts';
import { HugeiconsIcon } from '@hugeicons/react';
import type { IconSvgElement } from '@hugeicons/react';
import {
  Alert02Icon,
  AnalyticsUpIcon,
  ArrowReloadHorizontalIcon,
  CalendarRemove01Icon,
  CheckmarkCircle02Icon,
  CustomerSupportIcon,
  DashboardSquare03Icon,
  Globe02Icon,
  Invoice03Icon,
  Package01Icon,
  StoreManagement01Icon,
  UserGroupIcon,
  Wallet02Icon,
} from '@hugeicons-pro/core-stroke-rounded';
import {
  ownerStatsService,
  type AdminProductivity,
  type FeaturesAdoption,
  type GeographyMarketSignals,
  type KeyKPIs,
  type OrdersPlatformUsage,
  type RiskAttention,
  type StoreMetrics,
} from '../services/ownerStatsService';
import { useAuth } from '../contexts/AuthContext';
import { PageHeader, SecondaryActionButton, Segmented, StatStrip, StatusPill, TableShell, EmptyState, LoadingState, type EmptyKind } from '@/components/dashboard';
import type { StatusTone } from '@/components/dashboard';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { firstPath } from '@/lib/permissions';

const Dashboard = () => {
  const { can, permissionsReady } = useAuth();

  if (!permissionsReady) return <LoadingState />;

  // Members without the home page land on their first page instead.
  if (!can('home')) {
    const target = firstPath(can);
    return target === '/dashboard' ? null : <Navigate to={target} replace />;
  }

  return <OwnerDashboard />;
};

const OwnerDashboard = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [kpis, setKpis] = useState<KeyKPIs>({});
  const [storeMetrics, setStoreMetrics] = useState<StoreMetrics>({});
  const [ordersData, setOrdersData] = useState<OrdersPlatformUsage>({});
  const [featuresData, setFeaturesData] = useState<FeaturesAdoption>({});
  const [riskData, setRiskData] = useState<RiskAttention>({});
  const [geographyData, setGeographyData] = useState<GeographyMarketSignals>({});
  const [adminData, setAdminData] = useState<AdminProductivity>({});
  const [failed, setFailed] = useState<string[]>([]);

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);

      // One failing endpoint used to blank every card to 0, which reads as
      // "nothing happened" rather than "couldn't load". Load what loads and
      // say which part is missing.
      const sections = [
        ['المؤشرات المالية', ownerStatsService.getKeyKPIs(), setKpis],
        ['المتاجر', ownerStatsService.getStoreMetrics(), setStoreMetrics],
        ['الطلبات', ownerStatsService.getOrdersPlatformUsage(), setOrdersData],
        ['الميزات', ownerStatsService.getFeaturesAdoption(), setFeaturesData],
        ['المخاطر', ownerStatsService.getRiskAttention(), setRiskData],
        ['الجغرافيا', ownerStatsService.getGeographyMarketSignals(), setGeographyData],
        ['الدعم', ownerStatsService.getAdminProductivity(), setAdminData],
      ] as const;
      const results = await Promise.allSettled(sections.map(([, request]) => request));
      const missing: string[] = [];
      results.forEach((result, index) => {
        const [label, , apply] = sections[index];
        if (result.status === 'fulfilled') {
          (apply as (value: unknown) => void)(result.value ?? {});
        } else {
          missing.push(label);
          console.error(`Error fetching dashboard ${label}:`, result.reason);
        }
      });
      setFailed(missing);
    } catch (err) {
      console.error('Error fetching dashboard data:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const revenueDaily = kpis.revenue_daily ?? [];
  const revenueOption = useMemo<EChartsOption>(() => ({
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      textStyle: { fontFamily: 'IBM Plex Sans Arabic, Inter, sans-serif' },
      valueFormatter: (value) => formatMoney(Number(value)),
    },
    grid: { left: 8, right: 8, top: 16, bottom: 8, containLabel: true },
    xAxis: {
      type: 'category',
      data: revenueDaily.map((day) => day.date.slice(5).replace('-', '/')),
      axisTick: { show: false },
      axisLine: { lineStyle: { color: '#e4e4e7' } },
      axisLabel: { color: '#a1a1aa', fontSize: 10, fontFamily: 'IBM Plex Sans Arabic, Inter, sans-serif' },
    },
    yAxis: {
      type: 'value',
      splitLine: { show: false },
      axisLabel: { color: '#a1a1aa', fontSize: 10, fontFamily: 'IBM Plex Sans Arabic, Inter, sans-serif' },
    },
    series: [{
      name: 'إيرادات المنصة',
      type: 'bar',
      barMaxWidth: 14,
      itemStyle: { color: '#2a78d6', borderRadius: [4, 4, 0, 0] },
      data: revenueDaily.map((day) => day.amount),
    }],
  }), [kpis.revenue_daily]); // eslint-disable-line react-hooks/exhaustive-deps

  const byStatus = ordersData.ordersByStatus;
  const ordersOption = useMemo<EChartsOption>(() => {
    const rows = [
      { name: 'قيد الانتظار', value: byStatus?.pending ?? 0 },
      { name: 'قيد التجهيز', value: byStatus?.processing ?? 0 },
      { name: 'تم الشحن', value: byStatus?.shipped ?? 0 },
      { name: 'تم التوصيل', value: byStatus?.delivered ?? 0 },
      { name: 'ملغاة', value: byStatus?.cancelled ?? 0 },
    ];
    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        textStyle: { fontFamily: 'IBM Plex Sans Arabic, Inter, sans-serif' },
      },
      grid: { left: 8, right: 8, top: 16, bottom: 8, containLabel: true },
      xAxis: {
        type: 'category',
        data: rows.map((row) => row.name),
        axisTick: { show: false },
        axisLine: { lineStyle: { color: '#e4e4e7' } },
        axisLabel: { color: '#a1a1aa', fontSize: 10, fontFamily: 'IBM Plex Sans Arabic, Inter, sans-serif' },
      },
      yAxis: {
        type: 'value',
        minInterval: 1,
        splitLine: { show: false },
        axisLabel: { color: '#a1a1aa', fontSize: 10, fontFamily: 'IBM Plex Sans Arabic, Inter, sans-serif' },
      },
      series: [{
        name: 'الطلبات',
        type: 'bar',
        barMaxWidth: 32,
        // The count on each bar, so the five add up to the total on a phone too.
        label: { show: true, position: 'top', color: '#52525b', fontSize: 11, fontFamily: 'Inter, sans-serif' },
        data: rows.map((row) => ({
          value: row.value,
          itemStyle: { color: '#2a78d6', borderRadius: [4, 4, 0, 0] },
        })),
      }],
    };
  }, [byStatus]);

  /**
   * Every store lands in exactly one slice. The pie used to show "active",
   * "without products" and "without orders" side by side, which overlap (a
   * store with no products usually has no orders either), so its percentages
   * added up to more than the platform.
   */
  const storeGroups = useMemo(() => {
    const total = storeMetrics.totalStores || 0;
    const active = storeMetrics.activeStores || 0;
    const withoutOrders = storeMetrics.storesWithoutOrders || 0;
    const empty = storeMetrics.storesWithoutProductsOrOrders;
    const dormant = Math.max(0, total - withoutOrders - active);
    if (empty == null) {
      // Older server: can't separate "no products" from "no orders" yet.
      return [
        { name: 'طلب خلال 30 يوماً', value: active },
        { name: 'لها طلبات سابقة فقط', value: dormant },
        { name: 'بدون طلبات', value: withoutOrders },
      ];
    }
    return [
      { name: 'طلب خلال 30 يوماً', value: active },
      { name: 'لها طلبات سابقة فقط', value: dormant },
      { name: 'لديها منتجات بلا طلبات', value: Math.max(0, withoutOrders - empty) },
      { name: 'بلا منتجات ولا طلبات', value: empty },
    ];
  }, [storeMetrics]);

  const revenueEmpty = !revenueDaily.some((day) => day.amount > 0);
  const ordersEmpty = !byStatus || !Object.values(byStatus).some((count) => count > 0);
  const storesEmpty = !storeMetrics.totalStores;

  const expiredSubscriptions = riskData.storesWithExpiredSubscriptions?.length || 0;
  /**
   * Stores, not alerts: a store with two reasons counts once. The order-drop
   * list is a reason too. The note lists how many alerts of each kind.
   */
  const riskStores = new Set<string>([
    ...(riskData.storesWithExpiredSubscriptions ?? []).map((row) => row.storeId),
    ...(riskData.storesWithHighRefunds ?? []).map((row) => row.storeId),
    ...(riskData.abusedCoupons ?? []).map((row) => row.storeId ?? row.couponId),
    ...(riskData.storesWithDropInOrders ?? []).map((row) => row.storeId),
  ]).size;
  const riskCount = riskStores;
  const dropCount = riskData.storesWithDropInOrders?.length ?? 0;
  const dropEligible = riskData.dropEligibleStores;

  const activeShare = storeMetrics.totalStores
    ? Math.round(((storeMetrics.activeStores || 0) / storeMetrics.totalStores) * 100)
    : null;

  const openTickets = adminData.ticketsOpen ?? adminData.ticketsOpened;
  const settledOrders = (byStatus?.delivered ?? 0) + (byStatus?.cancelled ?? 0);
  const openOrders = (byStatus?.pending ?? 0) + (byStatus?.processing ?? 0) + (byStatus?.shipped ?? 0);
  const successRate = ordersData.orderSuccessRate ?? 0;
  const totalStores = storeMetrics.totalStores || 0;
  const withoutProducts = storeMetrics.storesWithoutProducts || 0;
  const statesWithOrders = geographyData.ordersByState?.length || 0;
  const topState = geographyData.mostCommonState;
  const avgReply = adminData.avgResponseTimeHours;

  const indicatorRows: Array<{
    label: string;
    value: string;
    tone: StatusTone;
    status: string;
    note: string;
    icon: IconSvgElement;
  }> = [
    settledOrders === 0
      ? {
          label: 'نسبة التسليم من الطلبات المحسومة',
          value: '—',
          tone: 'slate',
          status: 'لا بيانات',
          note: 'لا توجد طلبات محسومة (مسلّمة أو ملغاة) بعد',
          icon: CheckmarkCircle02Icon,
        }
      : {
          label: 'نسبة التسليم من الطلبات المحسومة',
          value: `${successRate.toFixed(1)}%`,
          tone: successRate >= 80 ? 'green' : successRate >= 60 ? 'amber' : 'red',
          status: successRate >= 80 ? 'جيد' : successRate >= 60 ? 'متوسط' : 'ضعيف',
          note: `${(byStatus?.delivered ?? 0).toLocaleString('en-US')} مسلّمة من ${settledOrders.toLocaleString('en-US')} محسومة · ${openOrders.toLocaleString('en-US')} قيد التنفيذ لا تدخل`,
          icon: CheckmarkCircle02Icon,
        },
    {
      label: 'قيمة طلبات المتاجر المسلّمة',
      value: formatMoney(kpis.store_sales_total),
      tone: 'blue',
      status: 'للمتابعة',
      note: `مال التجار لا ميل · كل الفترات، بعد الخصم وبدون أجور التوصيل · هذا الشهر ${formatMoney(kpis.store_sales_this_month)}`,
      icon: Invoice03Icon,
    },
    {
      label: 'اشتراكات مدفوعة سارية',
      value: (kpis.paying_subscriptions ?? 0).toLocaleString('en-US'),
      tone: (kpis.paying_subscriptions ?? 0) > 0 ? 'green' : 'slate',
      status: (kpis.paying_subscriptions ?? 0) > 0 ? 'مستقر' : 'لا يوجد',
      note: `إيراد شهري متكرر ${formatMoney(kpis.monthly_recurring_revenue)}`,
      icon: Wallet02Icon,
    },
    {
      label: 'اشتراكات منتهية',
      value: expiredSubscriptions.toLocaleString('en-US'),
      tone: expiredSubscriptions > 0 ? 'red' : 'green',
      status: expiredSubscriptions > 0 ? 'متابعة' : 'مستقر',
      note: 'متاجر انتهت مدة اشتراكها',
      icon: Alert02Icon,
    },
    {
      label: 'متاجر بلا منتجات حالياً',
      value: withoutProducts.toLocaleString('en-US'),
      tone: withoutProducts > 0 ? 'amber' : 'green',
      status: withoutProducts > 0 ? 'متابعة' : 'مستقر',
      note: totalStores
        ? `${Math.round((withoutProducts / totalStores) * 100)}% من المتاجر · يشمل متاجر لها طلبات سابقة`
        : 'لا توجد متاجر',
      icon: Package01Icon,
    },
    {
      label: 'محافظات التسليم',
      value: statesWithOrders.toLocaleString('en-US'),
      tone: 'blue',
      status: statesWithOrders > 0 ? 'نشط' : 'لا بيانات',
      note: topState ? `من عنوان التسليم في الطلب · الأكثر: ${topState.stateName} (${topState.orderCount.toLocaleString('en-US')})` : 'لا توجد طلبات بعنوان محافظة',
      icon: Globe02Icon,
    },
    {
      label: 'تبني الميزات',
      value: `${formatCount(featuresData.storesUsingOnlinePayments ?? 0)} من ${formatCount(totalStores)} دفع إلكتروني`,
      tone: 'violet',
      status: 'للمتابعة',
      // Set up, not used: a payment method switched on, a coupon made, a courier linked.
      note: `متاجر فعّلت الميزة لا استخدمتها · كوبونات ${formatCount(featuresData.storesUsingCoupons ?? 0)} · شركة توصيل ${formatCount(featuresData.storesUsingDeliveryIntegration ?? 0)}`,
      icon: AnalyticsUpIcon,
    },
    {
      label: 'متوسط زمن الرد على التذاكر',
      value: avgReply ? formatHours(avgReply) : '—',
      tone: !avgReply ? 'slate' : avgReply <= 4 ? 'green' : avgReply <= 24 ? 'amber' : 'red',
      status: !avgReply ? 'لا بيانات' : avgReply <= 4 ? 'جيد' : avgReply <= 24 ? 'متوسط' : 'بطيء',
      note: adminData.ticketsWithFirstReply != null
        ? `من فتح التذكرة حتى أول رد · من ${formatCount(adminData.ticketsWithFirstReply)} تذكرة لها رد، كل الفترات`
        : 'من فتح التذكرة حتى أول رد من الفريق',
      icon: CustomerSupportIcon,
    },
  ];

  if (loading) return <DashboardSkeleton />;

  return (
    <div className="page-shell text-right" dir="rtl">
      <PageHeader
        title="لوحة التحكم"
        description={<>أهلاً {user?.name || 'بك'}، هذه نظرة شاملة على أداء المنصة</>}
        icon={<HugeiconsIcon icon={DashboardSquare03Icon} size={18} strokeWidth={2} />}
        action={(
          <SecondaryActionButton onClick={() => fetchDashboardData(true)}>
            تحديث البيانات
            <HugeiconsIcon
              icon={ArrowReloadHorizontalIcon}
              size={16}
              strokeWidth={2}
              className={cn(refreshing && 'animate-spin')}
            />
          </SecondaryActionButton>
        )}
      />

      {failed.length > 0 && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[13px] font-medium text-red-600">
          تعذّر تحميل بعض الأرقام ({failed.join('، ')}). الأرقام الظاهرة كـ «—» غير متوفرة وليست صفراً.
        </div>
      )}

      <StatStrip
        cols={4}
        items={[
          {
            label: 'إجمالي المتاجر',
            value: formatCount(storeMetrics.totalStores),
            sub: `اليوم ${formatCount(storeMetrics.newStoresToday)} · الشهر ${formatCount(storeMetrics.newStoresThisMonth)}`,
            icon: <HugeiconsIcon icon={StoreManagement01Icon} />,
          },
          {
            label: 'متاجر تلقت طلباً',
            value: formatCount(storeMetrics.activeStores),
            sub: activeShare != null ? `${activeShare}% من المتاجر · خلال 30 يوماً` : 'خلال 30 يوماً',
            icon: <HugeiconsIcon icon={UserGroupIcon} />,
          },
          {
            label: 'صافي تحصيلات ميل',
            value: formatMoney(kpis.total_revenue),
            sub: `اليوم ${formatMoney(kpis.revenue_today)} · الشهر ${formatMoney(kpis.revenue_this_month)}`,
            icon: <HugeiconsIcon icon={Wallet02Icon} />,
            tone: 'green',
          },
          {
            label: 'إجمالي الطلبات',
            value: formatCount(ordersData.totalOrders),
            sub: `كل المتاجر · اليوم ${formatCount(ordersData.ordersToday)} · آخر 7 أيام ${formatCount(ordersData.ordersLast7Days)}`,
            icon: <HugeiconsIcon icon={Invoice03Icon} />,
          },
          {
            label: 'تذاكر مفتوحة',
            value: formatCount(openTickets),
            sub: `محلولة ${formatCount(adminData.ticketsResolved)}`,
            icon: <HugeiconsIcon icon={CustomerSupportIcon} />,
            tone: openTickets ? 'amber' : undefined,
          },
          {
            label: 'متاجر بهبوط طلبات',
            value: dropEligible === 0 ? '—' : formatCount(riskData.storesWithDropInOrders?.length),
            // 50%+ fewer orders than the 30 days before, among stores with 10+ orders then.
            sub: dropEligible === 0
              ? 'لا بيانات كافية: لا متجر بـ 10 طلبات في الشهر السابق'
              : `هبوط 50%+ عن الـ 30 يوماً السابقة${dropEligible != null ? ` · من ${formatCount(dropEligible)} متجراً يمكن قياسه` : ''}`,
            icon: <HugeiconsIcon icon={Package01Icon} />,
            tone: riskData.storesWithDropInOrders?.length ? 'amber' : undefined,
          },
          {
            label: 'اشتراكات منتهية',
            value: riskData.storesWithExpiredSubscriptions ? formatCount(expiredSubscriptions) : '—',
            icon: <HugeiconsIcon icon={CalendarRemove01Icon} />,
            tone: expiredSubscriptions ? 'red' : undefined,
          },
          {
            label: 'متاجر تحتاج متابعة',
            value: riskData.storesWithExpiredSubscriptions ? riskCount.toLocaleString('en-US') : '—',
            sub: riskData.storesWithExpiredSubscriptions
              ? `منتهية ${formatCount(expiredSubscriptions)} · إلغاء مرتفع ${formatCount(riskData.storesWithHighRefunds?.length ?? 0)} · كوبونات ${formatCount(riskData.abusedCoupons?.length ?? 0)} · هبوط ${formatCount(dropCount)}`
              : undefined,
            icon: <HugeiconsIcon icon={Alert02Icon} />,
            tone: riskCount ? 'red' : undefined,
          },
        ]}
      />

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        <TabbedChartPanel
          tabs={[
            {
              key: 'revenue',
              label: 'الإيرادات',
              description: 'ما دفعه التجار لمِل يومياً، آخر 30 يوماً، بعد الاسترجاع',
              empty: revenueEmpty,
              emptyText: kpis.revenue_daily ? 'لا توجد مدفوعات خلال آخر 30 يوماً' : 'الرسم اليومي يحتاج تحديث الخادم',
              emptyKind: 'trend',
              emptyIcon: Banknote,
              option: revenueOption,
            },
            {
              key: 'orders',
              label: 'الطلبات',
              description: `كل المتاجر، كل الفترات: ${formatCount(ordersData.totalOrders)} طلب حسب الحالة`,
              empty: ordersEmpty,
              emptyText: byStatus ? 'لا توجد طلبات للعرض' : 'الرسم يحتاج تحديث الخادم',
              emptyKind: 'bars',
              emptyIcon: ShoppingBag,
              option: ordersOption,
            },
            {
              key: 'stores',
              label: 'حالة المتاجر',
              description: `كل متجر في شريحة واحدة · ${formatCount(storeMetrics.activeStores)} تلقت طلباً خلال 30 يوماً من أصل ${formatCount(storeMetrics.totalStores)}`,
              empty: storesEmpty,
              emptyText: 'لا توجد بيانات متاجر للعرض',
              emptyKind: 'ranked',
              emptyIcon: Store,
              content: <RankedShares rows={storeGroups} total={storeMetrics.totalStores || 0} />,
            },
          ]}
        />

        <TableShell>
          <table className="w-full">
            <thead>
              <tr>
                <th className="text-right">المؤشر</th>
                <th className="text-right">القيمة</th>
                <th className="text-right">الحالة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {indicatorRows.map((row) => (
                <tr key={row.label} className="text-zinc-700 transition hover:bg-zinc-50/70">
                  <td>
                    <div className="flex items-start gap-2">
                      <HugeiconsIcon icon={row.icon} size={14} strokeWidth={2} className="mt-0.5 shrink-0 text-zinc-400" />
                      <div className="min-w-0">
                        <p className="font-medium text-zinc-900">{row.label}</p>
                        <p className="text-[11px] leading-4 text-zinc-500">{row.note}</p>
                      </div>
                    </div>
                  </td>
                  <td className="whitespace-nowrap font-medium tabular-nums text-zinc-900">{row.value}</td>
                  <td>
                    <StatusPill tone={row.tone}>{row.status}</StatusPill>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableShell>
      </div>
    </div>
  );
};

const DashboardSkeleton = () => (
  <div className="page-shell text-right" dir="rtl">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-2.5">
        <Skeleton className="size-9 rounded-lg" />
        <div className="space-y-1.5">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-3.5 w-56 max-w-full" />
        </div>
      </div>
      <Skeleton className="h-9 w-full rounded-lg sm:w-32" />
    </div>
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {Array.from({ length: 4 }).map((_, index) => (
        <div key={index} className="space-y-2 rounded-xl border bg-card px-4 py-3">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-6 w-20" />
          <Skeleton className="h-3 w-32" />
        </div>
      ))}
    </div>
    <Skeleton className="h-11 w-full rounded-xl" />
    <div className="grid grid-cols-1 gap-3 xl:grid-cols-[1.6fr_1fr]">
      {Array.from({ length: 2 }).map((_, index) => (
        <div key={index} className="space-y-3 rounded-xl border bg-card px-4 py-3">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-64 w-full rounded-lg" />
        </div>
      ))}
    </div>
    <div className="space-y-2 rounded-xl border bg-card p-4">
      {Array.from({ length: 6 }).map((_, index) => (
        <Skeleton key={index} className="h-8 w-full rounded-md" />
      ))}
    </div>
  </div>
);

type ChartTab = {
  key: string;
  label: string;
  description: string;
  option?: EChartsOption;
  /** Drawn instead of a chart (e.g. a ranked list). */
  content?: ReactNode;
  empty?: boolean;
  emptyText?: string;
  emptyKind?: EmptyKind;
  emptyIcon?: LucideIcon;
};

const ChartBody = ({ option, content, empty, emptyText = 'لا توجد بيانات', emptyKind = 'bars', emptyIcon }: { option?: EChartsOption; content?: ReactNode; empty?: boolean; emptyText?: string; emptyKind?: EmptyKind; emptyIcon?: LucideIcon }) => (
  <div className="relative h-[17rem] w-full" dir={content ? undefined : 'ltr'}>
    {empty ? (
      <div className="grid h-full place-items-center" dir="rtl">
        <EmptyState compact kind={emptyKind} icon={emptyIcon} title={emptyText} hint="ستظهر هنا عند توفر البيانات" />
      </div>
    ) : content ?? (
      <ReactECharts option={option} style={{ height: '100%', width: '100%' }} opts={{ renderer: 'canvas' }} notMerge lazyUpdate />
    )}
  </div>
);

/** Two breakdowns that share a card, switched by tabs in its header. */
const TabbedChartPanel = ({ tabs }: { tabs: ChartTab[] }) => {
  const [active, setActive] = useState(tabs[0]?.key);
  const tab = tabs.find((t) => t.key === active) ?? tabs[0];
  return (
    <Card className="gap-3 overflow-hidden rounded-2xl border-zinc-200/80 py-5 shadow-none">
      <CardHeader className="gap-2 px-5">
        <Segmented options={tabs} value={tab.key} onChange={setActive} className="w-fit" />
        <CardDescription className="text-xs text-zinc-500">{tab.description}</CardDescription>
      </CardHeader>
      <CardContent className="px-4 pt-0">
        <ChartBody option={tab.option} content={tab.content} empty={tab.empty} emptyText={tab.emptyText} emptyKind={tab.emptyKind} emptyIcon={tab.emptyIcon} />
      </CardContent>
    </Card>
  );
};

/** A ranked list with thin share bars: reads better than a donut for 3–4 groups. */
const RankedShares = ({ rows, total }: { rows: { name: string; value: number }[]; total: number }) => {
  const ranked = [...rows].sort((a, b) => b.value - a.value);
  return (
    <ul className="flex h-full flex-col justify-center gap-5 px-1">
      {ranked.map((row) => {
        const share = total ? Math.round((row.value / total) * 100) : 0;
        return (
          <li key={row.name}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="text-zinc-700">{row.name}</span>
              <span className="tabular-nums text-ink" dir="ltr">
                {row.value.toLocaleString('en-US')}
                <span className="ms-2 text-xs text-zinc-400">{share}%</span>
              </span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-zinc-100">
              <div className="h-full rounded-full bg-[#2a78d6]" style={{ width: `${share}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
};

/** «—» when the server didn't send the number, so a missing figure never reads as 0. */
const formatMoney = (value?: number) =>
  value == null ? '—' : `${Math.round(value).toLocaleString('en-US')} د.ع`;

const formatCount = (value?: number) => (value == null ? '—' : value.toLocaleString('en-US'));

const formatHours = (hours: number) => {
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} دقيقة`;
  if (hours < 48) return `${hours.toFixed(1)} ساعة`;
  return `${(hours / 24).toFixed(1)} يوم`;
};

export default Dashboard;
