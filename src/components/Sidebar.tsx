import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ChevronLeft, ImageUp, LogOut } from 'lucide-react';
import { UserAvatar } from '@/components/UserAvatar';
import { AvatarPickerDialog } from '@/components/AvatarPickerDialog';
import { useAuth } from '../contexts/AuthContext';
import { useSupportUnread } from '../contexts/SupportUnreadContext';
import BrandLogo from './BrandLogo';
import { SidebarProvider, useSidebar as useShadcnSidebar } from '@/components/ui/sidebar';
import { cn } from '@/lib/utils';

type AppMenuItem = {
  path: string;
  label: string;
  icon: string;
  roles: Array<'owner' | 'employee' | 'support' | 'developer' | 'accountant'>;
  section: 'system' | 'user';
  badge?: string;
  dynamicBadge?: 'support-unread';
  flipIcon?: boolean;
};

/** Tabs: ادارة النظام + ادوات المستخدم (Figma) */
const menuItems: AppMenuItem[] = [
  { path: '/dashboard', label: 'لوحة التحكم', icon: '/sidebar/icon-dashboard.svg', roles: ['owner', 'employee', 'support', 'developer'], section: 'system' },
  { path: '/dashboard/journey', label: 'رحلة الزوار', icon: '/sidebar/icon-journey.svg', roles: ['owner'], section: 'system' },
  { path: '/dashboard/partners', label: 'شركاء ميل', icon: '/sidebar/icon-employees.svg', roles: ['owner', 'accountant'], section: 'system' },
  { path: '/dashboard/sales-team', label: 'فريق المبيعات', icon: '/sidebar/icon-employees.svg', roles: ['owner'], section: 'system' },
  { path: '/dashboard/employees', label: 'ادارة الموظفين', icon: '/sidebar/icon-employees.svg', roles: ['owner'], section: 'system' },
  { path: '/dashboard/accounting', label: 'الحسابات المالية', icon: '/sidebar/icon-accounting.svg', roles: ['owner', 'employee'], section: 'system', flipIcon: true },
  { path: '/dashboard/financial-ai', label: 'مالية الذكاء الاصطناعي', icon: '/sidebar/icon-financial-ai.svg', roles: ['owner'], section: 'system' },
  { path: '/dashboard/ai-generations', label: 'توليدات الذكاء', icon: '/sidebar/icon-financial-ai.svg', roles: ['owner', 'developer'], section: 'system' },
  { path: '/dashboard/unlimited-ai', label: 'الذكاء غير المحدود', icon: '/sidebar/icon-financial-ai.svg', roles: ['owner'], section: 'system' },
  { path: '/dashboard/payments', label: 'بوابات الدفع', icon: '/sidebar/icon-payments.svg', roles: ['owner'], section: 'system' },
  { path: '/dashboard/stores', label: 'أدارة المتجر', icon: '/sidebar/icon-stores.svg', roles: ['owner', 'employee'], section: 'user' },
  { path: '/dashboard/delivery', label: 'شركات الشحن', icon: '/sidebar/icon-delivery.svg', roles: ['owner'], section: 'user' },
  { path: '/dashboard/plans', label: 'باقات الاشتراك', icon: '/sidebar/icon-plans.svg', roles: ['owner'], section: 'user' },
  { path: '/dashboard/subscriptions', label: 'الاشتراكات', icon: '/sidebar/icon-plans.svg', roles: ['owner'], section: 'user' },
  { path: '/dashboard/support', label: 'الدعم الفني', icon: '/sidebar/icon-support.svg', roles: ['support', 'owner', 'developer'], section: 'user', dynamicBadge: 'support-unread' },
  { path: '/dashboard/domains', label: 'صحة النطاقات', icon: '/sidebar/icon-developer.svg', roles: ['owner', 'developer'], section: 'system' },
  { path: '/dashboard/developer', label: 'مطور النظام', icon: '/sidebar/icon-developer.svg', roles: ['developer'], section: 'user' },
];

const AppSidebar = () => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { state, toggleSidebar, isMobile, setOpenMobile, openMobile } = useShadcnSidebar();
  const { unreadTotal } = useSupportUnread();
  const [menuOpen, setMenuOpen] = useState(false);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const collapsed = !isMobile && state === 'collapsed';
  const mobileOpen = isMobile && openMobile;

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) {
        setMenuOpen(false);
      }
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

  const items = menuItems.filter((item) =>
    item.roles.includes(user?.role as AppMenuItem['roles'][number])
  );
  const systemItems = items.filter((i) => i.section === 'system');
  const userItems = items.filter((i) => i.section === 'user');

  const getBadge = (item: AppMenuItem) => {
    if (item.dynamicBadge === 'support-unread' && unreadTotal > 0) {
      return unreadTotal > 99 ? '99+' : `+${unreadTotal}`;
    }
    return item.badge;
  };
  const roleLabel = ({
    owner: 'مدير النظام',
    employee: 'موظف',
    support: 'دعم فني',
    developer: 'مطور النظام',
  } as Record<string, string>)[user?.role || 'owner'] || 'مدير النظام';


  const isActive = (path: string) =>
    path === '/dashboard' ? location.pathname === path : location.pathname.startsWith(path);

  const onNav = () => {
    if (isMobile) setOpenMobile(false);
  };

  const renderNavItem = (item: AppMenuItem) => {
    const active = isActive(item.path);
    const badge = getBadge(item);

    if (collapsed) {
      return (
        <Link
          key={item.path}
          to={item.path}
          onClick={onNav}
          title={item.label}
          className={cn(
            'relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-[18px] transition',
            active && 'bg-[#7d26f7]'
          )}
        >
          {active && (
            <>
              <img src="/sidebar/glow-a.svg" alt="" className="pointer-events-none absolute -bottom-4 right-[-20px] size-[120px] max-w-none" />
              <img src="/sidebar/glow-b.svg" alt="" className="pointer-events-none absolute -right-6 -top-2 size-[120px] max-w-none" />
            </>
          )}
          <span className="relative size-6">
            <img
              src={item.icon}
              alt=""
              width={24}
              height={24}
              className={cn('absolute inset-0 size-full', item.flipIcon && '-scale-x-100 rotate-180', active && 'brightness-0 invert')}
            />
          </span>
          {badge && (
            <span className="absolute left-1/2 top-[38px] z-10 flex h-4 min-w-[26px] -translate-x-1/2 items-center justify-center rounded-full bg-[#ff0808] px-1.5 text-[12px] font-bold leading-none text-white shadow-[0_0_12.5px_rgba(255,8,8,0.25)]">
              {badge}
            </span>
          )}
        </Link>
      );
    }

    // RTL: أيقونة + نص يمين، الشارة يسار
    return (
      <Link
        key={item.path}
        to={item.path}
        onClick={onNav}
        className={cn(
          'relative flex h-12 w-full shrink-0 items-center justify-between overflow-hidden rounded-[14px] px-3.5 py-3 transition',
          active ? 'bg-[#7d26f7]' : 'hover:bg-slate-50'
        )}
      >
        {active && (
          <>
            <img src="/sidebar/glow-a.svg" alt="" className="pointer-events-none absolute -bottom-[17px] right-[141px] size-[245px] max-w-none" />
            <img src="/sidebar/glow-b.svg" alt="" className="pointer-events-none absolute -right-10 -top-1.5 size-[245px] max-w-none" />
          </>
        )}

        <span className="relative z-10 flex items-center gap-2.5">
          <span className="relative size-6 shrink-0">
            <img
              src={item.icon}
              alt=""
              width={24}
              height={24}
              className={cn('absolute inset-0 size-full', item.flipIcon && '-scale-x-100 rotate-180', active && 'brightness-0 invert')}
            />
          </span>
          <span
            className={cn(
              'whitespace-nowrap text-right text-[16px] leading-[18px]',
              active ? 'font-bold text-white' : 'font-normal text-[#3b4656]'
            )}
          >
            {item.label}
          </span>
        </span>

        {badge ? (
          <span className="relative z-10 flex h-4 items-center justify-center rounded-full bg-[#ff0808] px-1.5 text-[12px] font-bold leading-none text-white shadow-[0_0_12.5px_rgba(255,8,8,0.25)]">
            {badge}
          </span>
        ) : (
          <span className="w-0" aria-hidden />
        )}
      </Link>
    );
  };

  const panel = (
    <aside
      className={cn(
        'flex h-full flex-col items-center overflow-hidden bg-white p-4',
        collapsed ? 'w-[92px]' : 'w-[min(100vw,277px)] sm:w-[277px]'
      )}
    >
      <div className={cn('flex min-h-0 w-full flex-1 flex-col gap-[18px]', !collapsed && 'w-[239px]')}>
        <div className="flex min-h-0 flex-1 flex-col gap-9">
          {/* RTL: الشعار يمين، زر الطي يسار */}
          <div
            className={cn(
              'flex shrink-0 overflow-hidden rounded-[20px] bg-linear-to-r from-[#f4f9fd] to-[#ebf6ff]',
              collapsed ? 'flex-col items-center gap-6 px-3 py-2' : 'items-center justify-between px-3 py-2'
            )}
          >
            <Link to="/dashboard" onClick={onNav} className="flex items-center gap-2.5" aria-label="mel.iq">
              <span className="flex size-[42px] shrink-0 items-center justify-center overflow-hidden rounded-full bg-white shadow-[0_0_25px_rgba(125,38,247,0.25)] ring-1 ring-[#ebf6ff]">
                <BrandLogo variant="mark" imageClassName="h-7 w-7" />
              </span>
              {!collapsed && (
                <div className="flex flex-col items-end gap-0.5 text-right">
                  <p className="text-sm font-bold leading-none text-[#04111c]" dir="ltr">mel.iq</p>
                  <p className="text-xs font-light text-[#6c809d]">نظام إدارة المتاجر</p>
                </div>
              )}
            </Link>

            <button
              type="button"
              onClick={() => (isMobile ? setOpenMobile(false) : toggleSidebar())}
              className="flex size-8 shrink-0 items-center justify-center rounded-lg text-[#6c809d] transition-colors hover:bg-white/70"
              aria-label={collapsed ? 'فتح القائمة' : 'إغلاق القائمة'}
            >
              <ChevronLeft
                className={cn(
                  'size-5 transition-transform duration-200',
                  // Sidebar is on the right: expanded → point right to collapse; collapsed → point left to open
                  !collapsed && 'rotate-180',
                )}
                strokeWidth={1.75}
              />
            </button>
          </div>

          {/* Nav sections */}
          <div className="flex min-h-0 flex-1 flex-col gap-9 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {systemItems.length > 0 && (
              <div className={cn('flex flex-col gap-2', collapsed ? 'items-center px-1.5' : 'items-end px-1.5')}>
                {!collapsed && (
                  <p className="w-full px-1 text-right text-sm font-normal leading-[18px] text-[#6c809d]">ادارة النظام</p>
                )}
                <nav className={cn('flex w-full flex-col gap-3', collapsed && 'items-center')}>
                  {systemItems.map(renderNavItem)}
                </nav>
              </div>
            )}

            {userItems.length > 0 && (
              <div className={cn('flex flex-col gap-2', collapsed ? 'items-center px-1.5' : 'items-end px-1.5')}>
                {!collapsed && (
                  <div className="flex w-full items-center gap-4 px-1">
                    <p className="shrink-0 text-right text-sm font-normal leading-[18px] text-[#6c809d]">ادوات المستخدم</p>
                    <img src="/sidebar/divider.svg" alt="" className="h-px min-w-0 flex-1" />
                  </div>
                )}
                <nav className={cn('flex flex-col gap-3', collapsed ? 'w-12 items-center' : 'w-full')}>
                  {userItems.map(renderNavItem)}
                </nav>
              </div>
            )}
          </div>
        </div>

        {/* User card + logout */}
        <div ref={menuRef} className="relative w-full shrink-0">
          {menuOpen && (
            <div
              className={cn(
                'absolute bottom-[calc(100%+10px)] z-20 overflow-hidden rounded-2xl bg-white shadow-xl ring-1 ring-slate-100',
                collapsed ? 'left-1/2 w-44 -translate-x-1/2' : 'inset-x-0'
              )}
            >
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setAvatarOpen(true);
                }}
                className="flex w-full items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-50"
              >
                <span>تغيير الصورة</span>
                <ImageUp className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-sm font-bold text-red-500 transition hover:bg-red-50 disabled:opacity-60"
              >
                <span>{loggingOut ? 'جاري الخروج...' : 'تسجيل الخروج'}</span>
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-expanded={menuOpen}
            aria-label="قائمة الحساب"
            className={cn(
              'flex items-center justify-center px-3 py-2 transition',
              collapsed ? 'w-[60px] rounded-[22px]' : 'w-full rounded-[22px]',
              menuOpen && 'ring-2 ring-white/40'
            )}
            style={{ backgroundImage: 'linear-gradient(199deg, rgb(182, 87, 255) 24%, rgb(0, 191, 255) 76%)' }}
          >
            {collapsed ? (
              <UserThumb seed={user?.id} src={user?.avatar} />
            ) : (
              <div className="flex w-full flex-1 items-center justify-between gap-[7px]">
                <UserThumb seed={user?.id} src={user?.avatar} />
                <div className="flex min-w-0 flex-1 items-center justify-between">
                  <div className="flex flex-col items-end gap-0.5 text-right text-xs text-white">
                    <p className="font-bold">{user?.name || 'مستخدم'}</p>
                    <p className="font-normal">{roleLabel}</p>
                  </div>
                  <img
                    src="/sidebar/chevron.svg"
                    alt=""
                    width={19}
                    height={19}
                    className={cn('transition', menuOpen ? 'scale-y-100' : '-scale-y-100')}
                  />
                </div>
              </div>
            )}
          </button>
        </div>
      </div>
    </aside>
  );

  return (
    <>
      {avatarOpen && <AvatarPickerDialog onClose={() => setAvatarOpen(false)} />}
      <div
        className={cn('hidden shrink-0 transition-[width] duration-200 md:block', collapsed ? 'w-[92px]' : 'w-[277px]')}
        aria-hidden
      />

      <div className="fixed inset-y-0 right-0 z-30 hidden h-svh md:block">{panel}</div>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-black/45 transition-opacity"
            aria-label="إغلاق القائمة"
            onClick={() => setOpenMobile(false)}
          />
          <div className="absolute inset-y-0 right-0 h-full animate-in slide-in-from-right duration-200 shadow-2xl">
            {panel}
          </div>
        </div>
      )}
    </>
  );
};

const UserThumb = ({ seed, src }: { seed?: string; src?: string | null }) => (
  <UserAvatar team seed={seed} src={src} className="size-11 ring-2 ring-white/60" />
);

export default AppSidebar;
export { SidebarProvider };
