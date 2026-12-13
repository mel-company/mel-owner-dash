import { Outlet, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import Sidebar from './Sidebar';
import BrandLogo from './BrandLogo';
import { useSidebar } from '@/components/ui/sidebar';
import { SupportUnreadProvider } from '@/contexts/SupportUnreadContext';

/**
 * Warid ops frame: a zinc-50 ground with the nav on it, and the page on a
 * floating white sheet (rounded, hairline border, soft shadow) on md and up.
 */
const DashboardLayout = () => {
  const { openMobile, setOpenMobile } = useSidebar();
  const location = useLocation();

  return (
    <SupportUnreadProvider>
      <div className="flex min-h-dvh w-full bg-zinc-50 md:gap-1 md:p-3" dir="rtl">
        <Sidebar />
        <main className="flex min-w-0 flex-1 flex-col bg-white md:rounded-2xl md:border md:border-zinc-200/80 md:shadow-sm">
          <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-zinc-200/80 bg-white/95 px-4 py-2.5 backdrop-blur md:hidden">
            <span className="flex items-center gap-2">
              <span className="grid size-7 place-items-center overflow-hidden rounded-lg ring-1 ring-zinc-200/80">
                <BrandLogo variant="mark" imageClassName="h-4.5 w-4.5" />
              </span>
              <span className="text-[15px] font-semibold text-ink" dir="ltr">mel.iq</span>
            </span>
            <button
              type="button"
              onClick={() => setOpenMobile(!openMobile)}
              aria-label={openMobile ? 'إغلاق القائمة' : 'فتح القائمة'}
              aria-expanded={openMobile}
              className="grid size-9 place-items-center rounded-xl text-zinc-600 transition hover:bg-zinc-100 active:scale-[0.97]"
            >
              {openMobile ? <X className="size-5" strokeWidth={1.75} /> : <Menu className="size-5" strokeWidth={1.75} />}
            </button>
          </header>

          <div key={location.pathname} className="page-enter mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 py-6 text-right sm:px-8 sm:py-8">
            <Outlet />
          </div>
        </main>
      </div>
    </SupportUnreadProvider>
  );
};

export default DashboardLayout;
