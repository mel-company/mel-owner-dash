/**
 * One key per admin page. The API keeps the same keys and role defaults in
 * mel-backend src/system-employee/permissions.ts: change both together.
 */
export type PageGroup = 'home' | 'stores' | 'money' | 'ai' | 'team';

export const PAGES = [
  { key: 'home', label: 'لوحة التحكم', path: '/dashboard', group: 'home' },
  { key: 'journey', label: 'رحلة الزوار', path: '/dashboard/journey', group: 'home' },
  { key: 'stores', label: 'إدارة المتاجر', path: '/dashboard/stores', group: 'stores' },
  { key: 'delivery', label: 'شركات الشحن', path: '/dashboard/delivery', group: 'stores' },
  { key: 'domains', label: 'صحة النطاقات', path: '/dashboard/domains', group: 'stores' },
  { key: 'inbox', label: 'صندوق الرسائل', path: '/dashboard/inbox', group: 'stores' },
  { key: 'whatsapp', label: 'رسائل واتساب', path: '/dashboard/whatsapp', group: 'stores' },
  { key: 'support', label: 'الدعم الفني', path: '/dashboard/support', group: 'stores' },
  { key: 'developer', label: 'مطور النظام', path: '/dashboard/developer', group: 'stores' },
  { key: 'subscriptions', label: 'الاشتراكات', path: '/dashboard/subscriptions', group: 'money' },
  { key: 'plans', label: 'باقات الاشتراك', path: '/dashboard/plans', group: 'money' },
  { key: 'accounting', label: 'الحسابات المالية', path: '/dashboard/accounting', group: 'money' },
  { key: 'payments', label: 'بوابات الدفع', path: '/dashboard/payments', group: 'money' },
  { key: 'ai-generations', label: 'توليدات الذكاء', path: '/dashboard/ai-generations', group: 'ai' },
  { key: 'unlimited-ai', label: 'الذكاء غير المحدود', path: '/dashboard/unlimited-ai', group: 'ai' },
  { key: 'financial-ai', label: 'مالية الذكاء', path: '/dashboard/financial-ai', group: 'ai' },
  { key: 'partners', label: 'شركاء ميل', path: '/dashboard/partners', group: 'team' },
] as const satisfies ReadonlyArray<{ key: string; label: string; path: string; group: PageGroup }>;

/** `employees` (team management) is for owners and admins only, never granted. */
export type PageKey = (typeof PAGES)[number]['key'] | 'employees';

export const PAGE_GROUPS: Array<{ key: PageGroup; label: string }> = [
  { key: 'home', label: 'الرئيسية' },
  { key: 'stores', label: 'المتاجر' },
  { key: 'money', label: 'الاشتراكات والمال' },
  { key: 'ai', label: 'الذكاء الاصطناعي' },
  { key: 'team', label: 'الفريق والشركاء' },
];

/** What each role opens until the owner picks pages for that member. */
export const ROLE_DEFAULTS: Record<string, PageKey[]> = {
  EMPLOYEE: ['home', 'stores', 'inbox', 'accounting'],
  SUPPORT: ['support', 'inbox'],
  DEVELOPER: ['developer', 'domains', 'inbox', 'whatsapp', 'support', 'ai-generations'],
  ACCOUNTANT: ['partners'],
};

const ALL: PageKey[] = [...PAGES.map((page) => page.key), 'employees'];

/** Owners and admins open every page and manage the team. */
export const hasFullAccess = (role?: string | null) => {
  const upper = (role || '').toUpperCase();
  return upper === 'OWNER' || upper === 'ADMIN';
};

export const roleDefaults = (role?: string | null): PageKey[] =>
  hasFullAccess(role) ? ALL : [...(ROLE_DEFAULTS[(role || '').toUpperCase()] ?? [])];

/** Where a member lands: the home page if they have it, else their first page. */
export const firstPath = (can: (page: PageKey) => boolean) =>
  PAGES.find((page) => can(page.key))?.path ?? '/dashboard';
