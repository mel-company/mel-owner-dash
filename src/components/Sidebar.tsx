import { useEffect, useLayoutEffect, useRef, useState, type ComponentType } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  Code,
  Coins,
  CreditCard,
  Crown,
  Globe,
  Handshake,
  Headset,
  ImageUp,
  Infinity as InfinityIcon,
  LayoutGrid,
  LogOut,
  ReceiptText,
  Repeat,
  Route,
  Sparkles,
  Store,
  Truck,
  Users,
  MessagesSquare,
  MessageCircle,
  type LucideProps,
} from 'lucide-react';
import { UserAvatar } from '@/components/UserAvatar';
import { AvatarPickerDialog } from '@/components/AvatarPickerDialog';
import { useAuth } from '../contexts/AuthContext';
import { useSupportUnread } from '../contexts/SupportUnreadContext';
import BrandLogo from './BrandLogo';
import { SidebarProvider, useSidebar as useShadcnSidebar } from '@/components/ui/sidebar';
import { cn } from '@/lib/utils';
import type { PageKey } from '@/lib/permissions';

type AppMenuItem = {
  path: string;
  label: string;
  icon: ComponentType<LucideProps>;
  page: PageKey;
  section: MenuGroup;
  badge?: string;
  dynamicBadge?: 'support-unread';
};

type MenuGroup = 'home' | 'stores' | 'money' | 'ai' | 'team';

/** Sidebar groups in order; `home` has no heading. */
const menuGroups: Array<{ key: MenuGroup; label?: string }> = [
  { key: 'home' },
  { key: 'stores', label: 'المتاجر' },
  { key: 'money', label: 'الاشتراكات والمال' },
  { key: 'ai', label: 'الذكاء الاصطناعي' },
  { key: 'team', label: 'الفريق والشركاء' },
];

const menuItems: AppMenuItem[] = [
  { path: '/dashboard', label: 'لوحة التحكم', icon: LayoutGrid, page: 'home', section: 'home' },
  { path: '/dashboard/journey', label: 'رحلة الزوار', icon: Route, page: 'journey', section: 'home' },
  { path: '/dashboard/stores', label: 'إدارة المتاجر', icon: Store, page: 'stores', section: 'stores' },
  { path: '/dashboard/delivery', label: 'شركات الشحن', icon: Truck, page: 'delivery', section: 'stores' },
  { path: '/dashboard/domains', label: 'صحة النطاقات', icon: Globe, page: 'domains', section: 'stores' },
  { path: '/dashboard/inbox', label: 'صندوق الرسائل', icon: MessagesSquare, page: 'inbox', section: 'stores' },
  { path: '/dashboard/whatsapp', label: 'رسائل واتساب', icon: MessageCircle, page: 'whatsapp', section: 'stores' },
  { path: '/dashboard/support', label: 'الدعم الفني', icon: Headset, page: 'support', section: 'stores', dynamicBadge: 'support-unread' },
  { path: '/dashboard/developer', label: 'مطور النظام', icon: Code, page: 'developer', section: 'stores' },
  { path: '/dashboard/subscriptions', label: 'الاشتراكات', icon: Repeat, page: 'subscriptions', section: 'money' },
  { path: '/dashboard/plans', label: 'باقات الاشتراك', icon: Crown, page: 'plans', section: 'money' },
  { path: '/dashboard/accounting', label: 'الحسابات المالية', icon: ReceiptText, page: 'accounting', section: 'money' },
  { path: '/dashboard/payments', label: 'بوابات الدفع', icon: CreditCard, page: 'payments', section: 'money' },
  { path: '/dashboard/ai-generations', label: 'توليدات الذكاء', icon: Sparkles, page: 'ai-generations', section: 'ai' },
  { path: '/dashboard/unlimited-ai', label: 'الذكاء غير المحدود', icon: InfinityIcon, page: 'unlimited-ai', section: 'ai' },
  { path: '/dashboard/financial-ai', label: 'مالية الذكاء', icon: Coins, page: 'financial-ai', section: 'ai' },
  { path: '/dashboard/partners', label: 'شركاء ميل', icon: Handshake, page: 'partners', section: 'team' },
  { path: '/dashboard/employees', label: 'إدارة الموظفين', icon: Users, page: 'employees', section: 'team' },
];

/**
 * Warid ops style: the rail is transparent on the zinc-50 ground, items are
 * quiet zinc text, and the active one sits on a white pill that glides
 * between items rather than jumping.
 */
const AppSidebar = () => {
  const { user, logout, can } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { isMobile, setOpenMobile, openMobile } = useShadcnSidebar();
  const { unreadTotal } = useSupportUnread();
  const [menuOpen, setMenuOpen] = useState(false);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLDivElement>(null);
  const [pill, setPill] = useState<{ top: number; height: number } | null>(null);

  const mobileOpen = isMobile && openMobile;

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [menuOpen]);

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    setMenuOpen(false);
    try {
      await logout();
      navigate('/login', { replace: true });
    } finally {
      setLoggingOut(false);
    }
  };

  const items = menuItems.filter((item) => can(item.page));
  const groups = menuGroups
    .map((group) => ({ ...group, items: items.filter((i) => i.section === group.key) }))
    .filter((group) => group.items.length > 0);

  const getBadge = (item: AppMenuItem) => {
    if (item.dynamicBadge === 'support-unread' && unreadTotal > 0) return unreadTotal > 99 ? '99+' : String(unreadTotal);
    return item.badge;
  };
  const roleLabel =
    ({ owner: 'المالك', admin: 'مدير', employee: 'موظف', support: 'دعم فني', developer: 'مطور النظام', accountant: 'محاسب' } as Record<string, string>)[
      user?.role || 'owner'
    ] || 'مدير النظام';

  const isActive = (path: string) => (path === '/dashboard' ? location.pathname === path : location.pathname.startsWith(path));

  // Measure the active item so the white pill can glide to it.
  useLayoutEffect(() => {
    const root = navRef.current;
    const active = root?.querySelector<HTMLElement>('[data-active="true"]');
    if (!root || !active) {
      setPill(null);
      return;
    }
    setPill({ top: active.offsetTop, height: active.offsetHeight });
  }, [location.pathname, mobileOpen, items.length]);

  const onNav = () => {
    if (isMobile) setOpenMobile(false);
  };

  const renderNavItem = (item: AppMenuItem) => {
    const active = isActive(item.path);
    const badge = getBadge(item);
    const Icon = item.icon;
    return (
      <Link
        key={item.path}
        to={item.path}
        onClick={onNav}
        data-active={active}
        className={cn(
          'relative z-10 flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium transition-colors',
          active ? 'text-zinc-900' : 'text-zinc-500 hover:text-zinc-900',
        )}
      >
        <Icon className="size-4 shrink-0" strokeWidth={1.75} />
        <span className="truncate">{item.label}</span>
        {badge && (
          <span
            className="ms-auto min-w-5 rounded-full bg-brand-600 px-1.5 text-center text-[11px] font-semibold leading-5 text-white tabular-nums"
            // The support badge counts unread messages, not open tickets.
            title={item.dynamicBadge === 'support-unread' ? `${badge} رسائل غير مقروءة من التجار` : undefined}
            aria-label={item.dynamicBadge === 'support-unread' ? `${badge} رسائل غير مقروءة` : undefined}
          >
            {badge}
          </span>
        )}
      </Link>
    );
  };

  const panel = (
    <aside className="flex h-full w-[min(100vw,224px)] flex-col bg-zinc-50 px-3 py-4 md:w-56 md:bg-transparent md:px-2 md:py-2">
      <Link to="/dashboard" onClick={onNav} className="mb-6 flex items-center gap-2.5 px-2" aria-label="منصة ميل">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white ring-1 ring-zinc-200/80">
          <BrandLogo variant="mark" imageClassName="!size-6" />
        </span>
        <span className="text-base font-semibold text-ink">منصة ميل</span>
        <span className="rounded-md bg-ink px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white" dir="ltr">
          Admin
        </span>
      </Link>

      <div ref={navRef} className="relative min-h-0 flex-1 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {pill && (
          <span
            aria-hidden
            className="absolute inset-x-0 rounded-xl bg-white shadow-sm ring-1 ring-zinc-200/70 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
            style={{ top: pill.top, height: pill.height }}
          />
        )}
        {groups.map((group, index) => (
          <div key={group.key} className={index > 0 ? 'mt-4' : undefined}>
            {group.label && (
              <p className="relative z-10 mb-1 px-3 text-[11px] font-medium text-zinc-400">{group.label}</p>
            )}
            <nav className="flex flex-col gap-0.5">{group.items.map(renderNavItem)}</nav>
          </div>
        ))}
      </div>

      <div ref={menuRef} className="relative mt-3 border-t border-zinc-200/80 pt-3">
        {menuOpen && (
          <div className="absolute inset-x-0 bottom-[calc(100%+6px)] z-20 overflow-hidden rounded-xl border border-zinc-200 bg-white py-1 shadow-lg">
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setAvatarOpen(true);
              }}
              className="flex w-full items-center gap-2 px-3 py-2 text-[13px] font-medium text-zinc-700 hover:bg-zinc-50"
            >
              <ImageUp className="size-4" strokeWidth={1.75} />
              تغيير الصورة
            </button>
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="flex w-full items-center gap-2 px-3 py-2 text-[13px] font-medium text-red-600 hover:bg-red-50 disabled:opacity-40"
            >
              <LogOut className="size-4 rtl:-scale-x-100" strokeWidth={1.75} />
              {loggingOut ? 'جاري الخروج...' : 'تسجيل الخروج'}
            </button>
          </div>
        )}
        <button
          type="button"
          onClick={() => setMenuOpen((open) => !open)}
          aria-expanded={menuOpen}
          aria-label="قائمة الحساب"
          className={cn('flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-start transition hover:bg-zinc-100', menuOpen && 'bg-zinc-100')}
        >
          <UserAvatar team seed={user?.id} src={user?.avatar} className="size-8" />
          <span className="min-w-0 flex-1">
            <bdi className="block truncate text-[13px] font-medium text-ink">{user?.name || 'مستخدم'}</bdi>
            <span className="block truncate text-xs text-zinc-500">{user?.email ? <span dir="ltr">{user.email}</span> : roleLabel}</span>
          </span>
          <ChevronDown className={cn('size-4 shrink-0 text-zinc-400 transition', menuOpen && 'rotate-180')} strokeWidth={1.75} />
        </button>
      </div>
    </aside>
  );

  return (
    <>
      {avatarOpen && <AvatarPickerDialog onClose={() => setAvatarOpen(false)} />}
      <div className="sticky top-3 hidden h-[calc(100dvh-1.5rem)] shrink-0 md:block">{panel}</div>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <button type="button" className="absolute inset-0 bg-zinc-900/30 backdrop-blur-[2px]" aria-label="إغلاق القائمة" onClick={() => setOpenMobile(false)} />
          <div className="absolute inset-y-0 right-0 h-full shadow-2xl animate-in slide-in-from-right duration-200">{panel}</div>
        </div>
      )}
    </>
  );
};

export default AppSidebar;
export { SidebarProvider };
