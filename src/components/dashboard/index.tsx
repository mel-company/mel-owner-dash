import {
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, ChevronLeft, ChevronRight, Loader2, MoreVertical, Pencil, Search, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { FormPendingContext, ModalCloseContext, useModalClose, useModalExit, usePending } from './modal-state';

export type StatTone = 'blue' | 'cyan' | 'teal' | 'amber' | 'rose' | 'violet' | 'emerald' | 'slate';

/**
 * Icon chips stay grey: a row of four differently coloured chips is what made
 * the old cards loud. Only the tones that carry a meaning keep a colour —
 * green for good/money in, amber for needs a look, red for a problem.
 */
const neutralTone = { wrap: 'bg-slate-100', icon: 'text-slate-500' };
const statTones: Record<StatTone, { wrap: string; icon: string }> = {
  blue: neutralTone,
  cyan: neutralTone,
  teal: neutralTone,
  violet: neutralTone,
  slate: neutralTone,
  amber: { wrap: 'bg-amber-50', icon: 'text-amber-600' },
  rose: { wrap: 'bg-red-50', icon: 'text-red-500' },
  emerald: { wrap: 'bg-emerald-50', icon: 'text-emerald-600' },
};

export const PageIcon = ({ children, className }: { children: ReactNode; className?: string }) => (
  <div className={cn('grid size-8 shrink-0 place-items-center rounded-md border border-slate-200 bg-white text-slate-600 [&_svg]:size-4', className)}>
    {children}
  </div>
);

export const PageHeader = ({
  title,
  description,
  icon,
  action,
}: {
  title: string;
  description: ReactNode;
  icon: ReactNode;
  action?: ReactNode;
}) => (
  <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between" dir="rtl">
    <div className="flex min-w-0 items-center gap-2.5">
      <PageIcon>{icon}</PageIcon>
      <div className="min-w-0 text-right">
        <h1 className="truncate text-base font-semibold leading-5 text-slate-950">{title}</h1>
        <p className="text-[11.5px] leading-4 text-slate-500">{description}</p>
      </div>
    </div>
    {action && <div className="flex w-full shrink-0 sm:w-auto sm:justify-start [&_button]:w-full sm:[&_button]:w-auto">{action}</div>}
  </div>
);

/** A page's secondary action (refresh, export): white, so blue stays on the one main button. */
export const SecondaryActionButton = ({
  children,
  onClick,
  className,
}: {
  children: ReactNode;
  onClick?: () => void;
  className?: string;
}) => (
  <Button
    type="button"
    variant="outline"
    onClick={onClick}
    className={cn('h-9 gap-1.5 rounded-lg border-slate-200 bg-white px-3.5 text-[13px] font-medium text-slate-700 shadow-none [&_svg]:size-4', className)}
  >
    {children}
  </Button>
);

export const PrimaryActionButton = ({
  children,
  onClick,
  type = 'button',
  className,
}: {
  children: ReactNode;
  onClick?: () => void;
  type?: 'button' | 'submit';
  className?: string;
}) => (
  <Button
    type={type}
    onClick={onClick}
    className={cn(
      'h-8 gap-1.5 rounded-md bg-blue-600 px-3 text-[12.5px] font-medium text-white shadow-none hover:bg-blue-700 [&_svg]:size-4',
      className,
    )}
  >
    {children}
  </Button>
);

/**
 * `sub` is a caption under the number, and is not `hint`.
 *
 * `hint` renders as an emerald badge beside the value — it was built for a
 * growth delta, and on the accounting page it was carrying `"12.6% ↗"` typed
 * into the markup, in the same green as a real one. A caption that says what
 * the number is made of ("موزّعة على 7 معاملات") is a different thing and
 * must not borrow that styling, or the next reader cannot tell a measured
 * figure from a described one.
 */
/** Text that is not a figure: has a letter in it (Latin or Arabic), or is a link/node. */
const isWordValue = (value: ReactNode) => {
  if (typeof value === 'string') return /[A-Za-z\u0600-\u06FF]/.test(value);
  if (typeof value === 'number' || typeof value === 'bigint') return false;
  return value != null && typeof value !== 'boolean';
};

export const StatCard = ({ title, value, icon, tone = 'blue', hint, sub }: { title: string; value: ReactNode; icon: ReactNode; tone?: StatTone; hint?: ReactNode; sub?: ReactNode }) => {
  const color = statTones[tone];
  const numericValue = !isWordValue(value);

  // Dense: the icon sits small beside the label, not in a chip of its own,
  // so a card is two lines (three with `sub`) and ~56px tall.
  return (
    <Card className="gap-0 rounded-lg py-2 shadow-none">
      <CardContent className="min-w-0 px-3 text-right">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className={cn('shrink-0 [&_svg]:size-3.5 [&_svg]:stroke-2', color.icon)}>{icon}</span>
          <CardTitle className="truncate text-[11.5px] leading-4 font-normal text-slate-500">{title}</CardTitle>
        </div>
        <div className="mt-0.5 flex min-w-0 items-baseline justify-start gap-1.5">
          <span
            dir={numericValue ? 'ltr' : 'auto'}
            className={cn(
              'min-w-0 font-semibold text-slate-950',
              numericValue ? 'text-[17px] leading-6 tabular-nums' : 'text-[13px] leading-5 wrap-anywhere',
            )}
          >
            {value}
          </span>
          {hint != null && hint !== false && (
            <Badge variant="secondary" className="rounded px-1 py-0 text-[10.5px] font-medium text-emerald-700 bg-emerald-50">
              {hint}
            </Badge>
          )}
        </div>
        {sub != null && sub !== false && <div className="truncate text-[11px] leading-4 text-slate-400">{sub}</div>}
      </CardContent>
    </Card>
  );
};

/**
 * Several figures in one bordered strip, divided by hairlines: the densest
 * way to show a row of numbers. `cols` is the desktop column count; phones
 * get two.
 */
export const StatStrip = ({
  items,
  cols = 4,
}: {
  items: Array<{ label: string; value: ReactNode; sub?: ReactNode; icon?: ReactNode; tone?: 'green' | 'amber' | 'red' }>;
  cols?: 4 | 5 | 6 | 8;
}) => {
  const grid = { 4: 'md:grid-cols-4', 5: 'md:grid-cols-5', 6: 'md:grid-cols-3 xl:grid-cols-6', 8: 'md:grid-cols-4 2xl:grid-cols-8' }[cols];
  return (
    <div className={cn('grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-100', grid)}>
      {items.map((item) => (
        <div key={item.label} className="min-w-0 bg-white px-3 py-2 text-right">
          <div className="flex min-w-0 items-center gap-1.5 text-slate-400 [&_svg]:size-3.5 [&_svg]:shrink-0">
            {item.icon}
            <span className="truncate text-[11.5px] leading-4 text-slate-500">{item.label}</span>
          </div>
          <div
            dir="ltr"
            className={cn(
              'mt-0.5 truncate text-right text-[17px] leading-6 font-semibold tabular-nums text-slate-950',
              item.tone === 'green' && 'text-emerald-700',
              item.tone === 'amber' && 'text-amber-600',
              item.tone === 'red' && 'text-red-600',
            )}
          >
            {item.value}
          </div>
          {item.sub != null && <div className="truncate text-[11px] leading-4 text-slate-400">{item.sub}</div>}
        </div>
      ))}
    </div>
  );
};

/**
 * A labelled figure with its own icon — the drawer counterpart to `StatCard`.
 *
 * Denser and flatter than the card, because a drawer puts three or four of
 * these in a row beside a chart. It was written privately inside
 * `CourierDetailDrawer`, and the gateways drawer needed the same three-up row
 * of figures; a second copy is how two panels that should look identical stop
 * looking identical the next time one of them is touched.
 *
 * `hint` is a caption, not a growth badge. There is no delta here on purpose:
 * neither the courier stats route nor the gateway activity route returns a
 * previous period, and a figure the server did not send must not be drawn.
 */
export const StatTile = ({
  label,
  value,
  hint,
  tone,
  icon,
  layout = 'row',
}: {
  label: string;
  value: string;
  hint?: string;
  /** Tailwind background + foreground for the icon chip, e.g. `bg-sky-50 text-sky-600`. */
  tone: string;
  icon: ReactNode;
  /**
   * `row` puts the icon beside the figure and `stack` puts it underneath.
   *
   * Not decoration: the row shares its width with the icon, which is fine for
   * a count and not for money. `2,480,000 د.ع` in a third of a 512px drawer
   * has about 75px to live in beside a 36px chip, and it shipped reading
   * «...,000» — a truncated figure that still looks like a figure, which is
   * the worst way for a number to be wrong.
   */
  layout?: 'row' | 'stack';
}) => {
  const chip = (
    <span className={cn('grid size-7 shrink-0 place-items-center rounded-md [&_svg]:size-4', tone)}>
      {icon}
    </span>
  );

  if (layout === 'stack') {
    return (
      // `h-full` + `mt-auto` so the chips share a baseline across a row of
      // tiles whether or not each one carries a hint line.
      <div className="flex h-full flex-col px-3 py-3 text-right">
        <p className="text-[11px] font-medium text-slate-400">{label}</p>
        <p className="mt-0.5 text-base font-medium leading-tight text-slate-950">
          {value}
        </p>
        {hint && <p className="text-[11px] font-medium text-slate-400">{hint}</p>}
        <div className="mt-auto flex justify-start pt-2">{chip}</div>
      </div>
    );
  }

  return (
    <div className="flex items-start justify-between gap-3 px-4 py-3">
      {chip}
      <div className="min-w-0 text-right">
        <p className="text-xs font-medium text-slate-400">{label}</p>
        <p className="mt-0.5 truncate text-lg font-medium text-slate-950">{value}</p>
        {hint && <p className="text-[11px] font-medium text-slate-400">{hint}</p>}
      </div>
    </div>
  );
};

export const AlertMessage = ({ children }: { children: ReactNode }) => (
  <div className="rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-[13px] font-semibold text-red-600">{children}</div>
);

export const SearchFiltersBar = ({
  search,
  onSearchChange,
  placeholder = 'ابحث',
  filterCount = 0,
  onFilterClick,
  filterPanel,
  children,
}: {
  search: string;
  onSearchChange: (value: string) => void;
  placeholder?: string;
  filterCount?: number;
  onFilterClick?: () => void;
  /**
   * The filters themselves, shown in a popover under the الفلاتر button.
   *
   * Optional and additive: a page that passes nothing keeps the old behaviour
   * where the button is a bare action and any controls sit beside it. Passing
   * a panel is what makes the button mean "filters" rather than "clear
   * filters", which is what a filter button normally means.
   */
  filterPanel?: ReactNode;
  children?: ReactNode;
}) => {
  /**
   * The panel is portalled for the same reason the row menus are.
   *
   * This bar sits inside `TableShell`, whose card is `overflow-hidden` and
   * whose body is `overflow-x-auto`. A panel positioned inside it is *clipped*
   * by those boundaries, not merely covered, so no `z-index` rescues it — and
   * the case that breaks is the easy one to miss, because it only shows when
   * the table is short: filter down to a single row and the card is shorter
   * than the panel, which then loses its last option.
   */
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [anchor, setAnchor] = useState<DOMRect | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  /** Measured during commit, so it is never painted in the wrong place. */
  const placePanel = useCallback(
    (node: HTMLDivElement | null) => {
      panelRef.current = node;
      if (!node || !anchor) return;
      const flipUp = anchor.bottom + 8 + node.offsetHeight > window.innerHeight;
      node.style.top = flipUp ? '' : `${anchor.bottom + 8}px`;
      node.style.bottom = flipUp ? `${window.innerHeight - anchor.top + 8}px` : '';
    },
    [anchor],
  );

  useEffect(() => {
    if (!filtersOpen) return;

    const close = () => setFiltersOpen(false);
    const onDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (panelRef.current?.contains(target)) return;
      if (triggerRef.current?.contains(target)) return;
      close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };

    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);

    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [filtersOpen]);

  return (
  <div className="flex w-full flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
    <div className="flex flex-wrap items-center gap-2">
      {children}
      <Button
        type="button"
        ref={triggerRef}
        variant={filterCount > 0 ? 'default' : 'outline'}
        onClick={() => {
          if (filterPanel) {
            setAnchor(triggerRef.current?.getBoundingClientRect() ?? null);
            setFiltersOpen((value: boolean) => !value);
          }
          onFilterClick?.();
        }}
        className={cn(
          'h-8 gap-1.5 rounded-md border-slate-200 px-2.5 text-[12.5px] font-medium shadow-none transition-all active:scale-95',
          filterCount > 0 && 'border-slate-300 bg-slate-100 text-slate-900 hover:bg-slate-100',
        )}
      >
        الفلاتر
        {filterCount > 0 && (
          <Badge className="rounded-full bg-slate-700 px-1.5 py-0 text-[10px] text-white">
            +{filterCount}
          </Badge>
        )}
        <SlidersHorizontal
          className={cn('h-4 w-4 transition-transform duration-200', filtersOpen && 'rotate-180')}
        />
      </Button>
      {filterPanel &&
        filtersOpen &&
        anchor &&
        createPortal(
          <div
            ref={placePanel}
            dir="rtl"
            className="fixed z-[9998] w-64 rounded-lg bg-white p-3 shadow-lg ring-1 ring-slate-200 animate-in fade-in zoom-in-95 duration-150"
            style={{
              top: anchor.bottom + 8,
              // Hung from the trigger's right edge in RTL, clamped to the window.
              left: Math.max(8, Math.min(anchor.right - 256, window.innerWidth - 264)),
            }}
          >
            {filterPanel}
          </div>,
          document.body,
        )}
    </div>
    <div className="flex w-full flex-1 flex-wrap items-center gap-2 sm:min-w-[240px] sm:max-w-xs sm:justify-end">
      <div className="relative min-w-0 flex-1">
        <Search className="absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
        <Input
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder={placeholder}
          className="h-8 rounded-md border-slate-200 bg-white pr-8 pl-3 text-[12.5px] shadow-none"
        />
      </div>
    </div>
  </div>
  );
};

/**
 * A table that turns into one card per row below `md`, and stays a table above.
 *
 * Every list screen here is a wide table (`min-w-[900px]` and up) in a
 * horizontally scrolling box, which on a phone showed two columns at a time and
 * hid the actions off the far edge. Rather than write a second, card-shaped
 * render for each screen — two layouts to keep in sync per page — the same
 * markup is restyled by `.table-cards` in `index.css`: the header row is hidden
 * and each body row stacks its cells, each prefixed by its column's header.
 *
 * Those labels come from `<thead>`, so pages need no extra props: this copies
 * each header's text onto the cells under it as `data-label`, which the CSS
 * prints with `attr()`. It re-runs whenever rows change, and counts `colSpan`
 * so a spanning cell (an empty state) gets no label and does not shift the
 * cells after it. The first cell is the card's title and is printed unlabelled;
 * the row's actions column (by its header, or an unlabelled last column) moves
 * up beside it.
 */
const ACTION_HEADERS = new Set(['إجراء', 'إجراءات', 'العمليات']);

export const CardTable = ({ children, className }: { children: ReactNode; className?: string }) => {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;

    const label = () => {
      root.querySelectorAll('table').forEach((table) => {
        const heads = Array.from(table.querySelectorAll(':scope > thead th')).map(
          (th) => th.textContent?.trim() ?? '',
        );
        const actions = heads.findIndex(
          (text, index) => ACTION_HEADERS.has(text) || (index > 0 && index === heads.length - 1 && text === ''),
        );
        table.querySelectorAll(':scope > tbody > tr').forEach((row) => {
          let column = 0;
          Array.from(row.children).forEach((cell) => {
            const span = (cell as HTMLTableCellElement).colSpan || 1;
            const text = span > 1 ? '' : heads[column] ?? '';
            if (cell.getAttribute('data-label') !== text) cell.setAttribute('data-label', text);
            cell.toggleAttribute('data-card-actions', span === 1 && column === actions);
            column += span;
          });
        });
      });
    };

    label();
    // Not `attributes`: the labels written above must not re-trigger this.
    const observer = new MutationObserver(label);
    observer.observe(root, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className={cn('table-cards', className)}>
      {children}
    </div>
  );
};

/**
 * The card a list screen's table sits in. Below `md` the card itself steps
 * back (no fill, border or shadow) so the row cards `CardTable` draws are not
 * boxed inside another card.
 */
export const TableShell = ({ children, footer }: { children: ReactNode; footer?: ReactNode }) => (
  <Card className="gap-0 overflow-hidden rounded-lg py-0 shadow-none max-md:overflow-visible max-md:rounded-none max-md:border-0 max-md:bg-transparent">
    <CardContent className="overflow-x-auto overscroll-x-contain p-0 [-webkit-overflow-scrolling:touch]">
      <CardTable>{children}</CardTable>
    </CardContent>
    {footer}
  </Card>
);

export const Pagination = ({
  page,
  totalPages,
  pageSize,
  pageSizeOptions = [10, 20, 50],
  onPageChange,
  onPageSizeChange,
}: {
  page: number;
  totalPages: number;
  pageSize: number;
  pageSizeOptions?: number[];
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
}) => {
  const pages = totalPages <= 5
    ? Array.from({ length: totalPages }, (_, index) => index + 1)
    : [1, 2, 3, '...', totalPages].filter((item, index, arr) => arr.indexOf(item) === index);

  return (
    <div className="flex flex-col-reverse gap-3 border-t border-slate-100 px-3 py-2 text-xs text-slate-500 sm:flex-row-reverse sm:items-center sm:justify-between sm:px-3">
      <label className="flex items-center justify-center gap-2 font-medium text-slate-600 sm:justify-start">
        <span className="whitespace-nowrap">العناصر لكل صفحة</span>
        <select
          value={pageSize}
          onChange={(event) => onPageSizeChange(Number(event.target.value))}
          className="h-7 rounded-md border border-slate-200 bg-white px-2 font-medium text-slate-700 outline-none"
        >
          {pageSizeOptions.map((option) => <option key={option} value={option}>{option}</option>)}
        </select>
      </label>
      <div className="flex flex-wrap items-center justify-center gap-1 sm:flex-row-reverse">
        {totalPages > 1 && (
          <Button
            type="button"
            variant="secondary"
            size="icon-sm"
            onClick={() => onPageChange(Math.max(1, page - 1))}
            disabled={page === 1}
            className="size-7 rounded-md"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
        )}
        {pages.map((item, index) => (
          typeof item === 'number' ? (
            <Button
              key={`${item}-${index}`}
              type="button"
              variant={item === page ? 'default' : 'secondary'}
              size="icon-sm"
              onClick={() => onPageChange(item)}
              className={cn('size-7 rounded-md text-xs font-medium', item === page && 'bg-slate-100 text-slate-900 ring-1 ring-slate-300 hover:bg-slate-100')}
            >
              {item}
            </Button>
          ) : (
            <span key={`dots-${index}`} className="px-1 font-medium text-slate-400">…</span>
          )
        ))}
        {totalPages > 1 && (
          <Button
            type="button"
            variant="secondary"
            size="icon-sm"
            onClick={() => onPageChange(Math.min(totalPages, page + 1))}
            disabled={page === totalPages}
            className="size-7 rounded-md"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        )}
      </div>
    </div>
  );
};

/**
 * The `<form>` around a SideDrawer. Pass an async submit handler (or one that
 * returns its promise) and the footer's save button shows a spinner and stays
 * disabled until it settles, the drawer can't be dismissed mid-save, and a
 * second Enter or click doesn't send the request twice.
 */
export const DrawerForm = ({
  onSubmit,
  className,
  children,
}: {
  onSubmit: (event: FormEvent<HTMLFormElement>) => unknown;
  className?: string;
  children: ReactNode;
}) => {
  const [pending, run] = usePending();

  return (
    <FormPendingContext.Provider value={pending}>
      <form
        className={className}
        onSubmit={(event) => {
          if (pending) {
            event.preventDefault();
            return;
          }
          void run(() => onSubmit(event));
        }}
      >
        {children}
      </form>
    </FormPendingContext.Provider>
  );
};

/**
 * The dimmed backdrop for a page's own modal or drawer, with the same open and
 * close animation as SideDrawer. Give the panel inside `modal-panel` (centred),
 * `drawer-panel` (bottom sheet on phones) or `drawer-panel-side`, and close it
 * with the function the children receive so the exit plays first. Clicking
 * the backdrop itself closes too, unless `dismissable` is false.
 */
export const ModalOverlay = ({
  onClose,
  className,
  locked = false,
  dismissable = true,
  children,
}: {
  onClose: () => void;
  className?: string;
  locked?: boolean;
  dismissable?: boolean;
  children: ReactNode;
}) => {
  const { closing, requestClose } = useModalExit(onClose, locked);

  return (
    <ModalCloseContext.Provider value={requestClose}>
      <div
        className={cn('modal-backdrop fixed inset-0 z-9999', className)}
        data-closing={closing || undefined}
        dir="rtl"
        onMouseDown={(event) => {
          if (dismissable && event.target === event.currentTarget) requestClose();
        }}
      >
        {children}
      </div>
    </ModalCloseContext.Provider>
  );
};

/** A cancel button for a ModalOverlay: closes it with the exit animation. */
export const ModalCancelButton = ({
  className,
  disabled,
  children = 'إلغاء',
}: {
  className?: string;
  disabled?: boolean;
  children?: ReactNode;
}) => {
  const close = useModalClose();
  return (
    <button type="button" disabled={disabled} onClick={() => close?.()} className={className}>
      {children}
    </button>
  );
};

export const Spinner = ({ className }: { className?: string }) => (
  <Loader2 aria-hidden className={cn('h-4 w-4 animate-spin', className)} />
);

export const SideDrawer = ({
  title,
  subtitle,
  icon,
  children,
  footer,
  onClose,
  maxWidth = 'max-w-3xl',
}: {
  title: string;
  subtitle?: string;
  icon: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  onClose: () => void;
  maxWidth?: string;
}) => {
  const saving = useContext(FormPendingContext);
  const { closing, requestClose } = useModalExit(onClose, saving);

  return (
    <ModalCloseContext.Provider value={requestClose}>
      <div
        className="modal-backdrop fixed inset-0 z-9999 bg-black/35"
        data-closing={closing || undefined}
        dir="rtl"
        onMouseDown={() => requestClose()}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          onMouseDown={(event) => event.stopPropagation()}
          className={cn(
            'drawer-panel fixed inset-x-0 bottom-0 z-10000 flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-xl bg-white px-4 py-4 shadow-2xl sm:inset-y-0 sm:left-0 sm:right-auto sm:max-h-none sm:rounded-none sm:px-5 sm:py-4',
            maxWidth
          )}
        >
          <div className="mb-4 flex shrink-0 items-start justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="flex min-w-0 items-center gap-3 sm:gap-4">
              <div className="min-w-0 text-right">
                <h2 className="text-base font-semibold text-slate-950">{title}</h2>
                {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
              </div>
              <PageIcon>{icon}</PageIcon>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => requestClose()}
              disabled={saving}
              aria-label="إغلاق"
              className="size-8 shrink-0 rounded-md text-slate-400 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">{children}</div>
          {footer && <div className="shrink-0 border-t border-slate-100 pt-3">{footer}</div>}
        </div>
      </div>
    </ModalCloseContext.Provider>
  );
};

export const DrawerFooter = ({
  onCancel,
  submitLabel = 'حفظ',
  cancelLabel = 'إلغاء',
  loading,
}: {
  onCancel: () => void;
  submitLabel?: string;
  cancelLabel?: string;
  loading?: boolean;
}) => {
  const formPending = useContext(FormPendingContext);
  const requestClose = useModalClose();
  const busy = loading || formPending;

  return (
    <div className="flex justify-end gap-2">
      <Button
        type="button"
        variant="secondary"
        disabled={busy}
        onClick={() => (requestClose ? requestClose(onCancel) : onCancel())}
        className="h-9 rounded-lg px-4 text-[13px] font-medium"
      >
        {cancelLabel}
      </Button>
      <Button
        type="submit"
        disabled={busy}
        aria-busy={busy || undefined}
        className="h-9 min-w-24 rounded-lg bg-blue-600 px-4 text-[13px] font-medium text-white hover:bg-blue-700 disabled:opacity-80"
      >
        {busy && <Spinner />}
        {submitLabel}
      </Button>
    </div>
  );
};

export const ConfirmDeleteModal = ({
  title,
  description,
  confirmLabel = 'حذف',
  onClose,
  onConfirm,
  preview,
}: {
  title: string;
  description: string;
  confirmLabel?: string;
  onClose: () => void;
  /** Return the request's promise to keep a spinner on the button until it ends. */
  onConfirm: () => unknown;
  preview?: ReactNode;
}) => {
  const [busy, run] = usePending();
  const { closing, requestClose } = useModalExit(onClose, busy);

  return (
    <div
      className="modal-backdrop fixed inset-0 z-9999 grid place-items-end bg-black/70 p-3 sm:place-items-center sm:p-6"
      data-closing={closing || undefined}
      dir="rtl"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) requestClose();
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
        className="modal-panel max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-xl bg-white p-5 text-right shadow-xl"
      >
        {preview && <div className="mb-4 flex min-h-24 items-center justify-center rounded-lg bg-red-50 p-3">{preview}</div>}
        <h2 className="text-base font-semibold text-slate-950">{title}</h2>
        <p className="mt-1.5 text-[13px] leading-6 text-slate-600">{description}</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="secondary" disabled={busy} onClick={() => requestClose()} className="h-9 rounded-lg px-4 text-[13px] font-medium">
            إلغاء
          </Button>
          <Button type="button" variant="destructive" disabled={busy} aria-busy={busy || undefined} onClick={() => void run(onConfirm)} className="h-9 rounded-lg px-4 text-[13px] font-medium disabled:opacity-80">
            {busy && <Spinner />}
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
};

export const FormField = ({ label, value, onChange, type = 'text', placeholder, required }: { label: string; value: string | number | undefined; onChange: (value: string) => void; type?: string; placeholder?: string; required?: boolean }) => (
  <div>
    <label className="mb-1.5 block text-xs text-slate-600">{label}</label>
    <Input
      type={type}
      value={value ?? ''}
      placeholder={placeholder}
      required={required}
      onChange={(event) => onChange(event.target.value)}
      className="h-9 rounded-lg border-slate-200 px-3 text-[13px] shadow-none"
    />
  </div>
);

export const TextAreaField = ({ label, value, onChange, placeholder, rows = 5 }: { label: string; value: string | undefined; onChange: (value: string) => void; placeholder?: string; rows?: number }) => (
  <div>
    <label className="mb-1.5 block text-xs text-slate-600">{label}</label>
    <textarea
      value={value ?? ''}
      placeholder={placeholder}
      rows={rows}
      onChange={(event) => onChange(event.target.value)}
      className="w-full resize-none rounded-lg border border-slate-200 bg-white px-3 py-2 text-[13px] outline-none placeholder:text-slate-400 focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
    />
  </div>
);

export const SelectField = ({ label, value, options, onChange, required }: { label: string; value: string | number | undefined; options: Array<{ value: string | number; label: string }>; onChange: (value: string) => void; required?: boolean }) => (
  <div>
    <label className="mb-1.5 block text-xs text-slate-600">{label}</label>
    <div className="relative">
      <select
        value={value ?? ''}
        required={required}
        onChange={(event) => onChange(event.target.value)}
        className="h-9 w-full appearance-none rounded-lg border border-slate-200 bg-white px-3 text-[13px] text-slate-700 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
      >
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
      <ChevronDown className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
    </div>
  </div>
);

/**
 * Pick several rows by id.
 *
 * The plan drawer used two comma-separated text boxes for features and modules,
 * which could never have worked: the server validates what it is sent as uuids,
 * so a typed feature name came back "One or more feature IDs are invalid". There
 * was also no endpoint listing either table, which is presumably why somebody
 * reached for free text. Both now exist, so this offers the real rows.
 *
 * `empty` says why the list is blank rather than rendering nothing — an operator
 * looking at an empty picker needs to know whether there is nothing to choose or
 * whether the request failed.
 */
export const CheckboxListField = ({
  label,
  options,
  selected,
  onChange,
  empty = 'لا توجد عناصر متاحة',
  hint,
}: {
  label: string;
  options: Array<{ id: string; name: string; description?: string }>;
  selected: string[];
  onChange: (ids: string[]) => void;
  empty?: string;
  hint?: string;
}) => {
  const toggle = (id: string) =>
    onChange(
      selected.includes(id)
        ? selected.filter((value) => value !== id)
        : [...selected, id],
    );

  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <label className="block text-xs font-medium text-slate-600">{label}</label>
        {hint ? <span className="text-xs text-slate-400">{hint}</span> : null}
      </div>
      <div className="max-h-56 space-y-0.5 overflow-y-auto rounded-lg border border-slate-200 bg-white p-2">
        {options.length === 0 ? (
          <p className="px-2 py-3 text-sm text-slate-400">{empty}</p>
        ) : (
          options.map((option) => (
            <label
              key={option.id}
              className="flex cursor-pointer items-start gap-3 rounded-xl px-2 py-2 hover:bg-slate-50"
            >
              <input
                type="checkbox"
                checked={selected.includes(option.id)}
                onChange={() => toggle(option.id)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 accent-blue-600"
              />
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-slate-700">
                  {option.name}
                </span>
                {option.description ? (
                  <span className="block text-xs text-slate-400">
                    {option.description}
                  </span>
                ) : null}
              </span>
            </label>
          ))
        )}
      </div>
    </div>
  );
};

export type StatusTone = 'slate' | 'green' | 'red' | 'blue' | 'violet' | 'amber';

/**
 * `dot` adds a filled circle before the label, in the tone's own colour.
 *
 * Optional and off by default, so every existing pill is unchanged. It exists
 * because the gateways table had grown a private copy of this component for
 * no reason other than the dot — which is a bad trade: a second pill that
 * drifts from this one the next time the palette moves, to carry six pixels.
 */
export const StatusPill = ({
  children,
  tone = 'slate',
  dot = false,
}: {
  children: ReactNode;
  tone?: StatusTone;
  dot?: boolean;
}) => {
  const tones: Record<StatusTone, string> = {
    slate: 'border-transparent bg-slate-100 text-slate-600',
    green: 'border-transparent bg-emerald-50 text-emerald-600',
    red: 'border-transparent bg-red-50 text-red-500',
    blue: 'border-transparent bg-blue-50 text-blue-600',
    violet: 'border-transparent bg-slate-100 text-slate-700',
    amber: 'border-transparent bg-orange-50 text-orange-500',
  };
  const dots: Record<StatusTone, string> = {
    slate: 'bg-slate-400',
    green: 'bg-emerald-500',
    red: 'bg-red-500',
    blue: 'bg-blue-500',
    violet: 'bg-slate-500',
    amber: 'bg-orange-500',
  };

  return (
    <Badge variant="outline" className={cn('h-5 rounded px-1.5 py-0 text-[11px] leading-5 font-medium', tones[tone])}>
      {dot && <span className={cn('me-1.5 h-1.5 w-1.5 rounded-full', dots[tone])} />}
      {children}
    </Badge>
  );
};

/**
 * The on/off control, in the two shapes this dashboard uses.
 *
 * Both lived as private copies in the pages: `StatusToggle` was defined
 * verbatim in `PaymentMethods.tsx` *and* `Employees.tsx`, and the gateways
 * table had a third, switch-shaped one of its own. Three controls for one
 * idea, none of them reachable from anywhere else, and none of them
 * announcing itself to a screen reader as anything but an unlabelled button.
 *
 * Which to use:
 *
 * - `StatusToggle` names the state in words — مفعل / معطل — and is right in a
 *   dense table where the label is the only thing carrying the meaning.
 * - `StatusSwitch` is the plain track-and-knob. Use it where a row already
 *   says the state another way (a status pill beside it), so the words would
 *   be said twice.
 *
 * Both are real `role="switch"` buttons with `aria-checked`, so the control
 * reads as a switch rather than as a button of unknown effect. `label` is
 * required on the switch for that reason: it has no text of its own.
 */
export const StatusToggle = ({
  active,
  onClick,
  title,
  label,
}: {
  active: boolean;
  onClick: () => void;
  title?: string;
  label?: string;
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={active}
    aria-label={label}
    onClick={onClick}
    title={title}
    className={cn(
      'inline-flex h-7 min-w-[76px] items-center rounded-full px-0.5 text-[11px] font-medium transition',
      active
        ? 'justify-start bg-emerald-100 text-emerald-600'
        : 'justify-end bg-orange-100 text-orange-500',
    )}
  >
    <span className="grid h-6 place-items-center rounded-full bg-white px-2.5 shadow-sm">
      {active ? 'مفعل' : 'معطل'}
    </span>
  </button>
);

export const StatusSwitch = ({
  active,
  onClick,
  label,
  disabled,
}: {
  active: boolean;
  onClick: () => void;
  /** Required: the control carries no text, so this is its whole name. */
  label: string;
  disabled?: boolean;
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={active}
    aria-label={label}
    disabled={disabled}
    onClick={onClick}
    className={cn(
      'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition',
      active ? 'bg-emerald-500' : 'bg-slate-200',
      disabled && 'cursor-not-allowed opacity-60',
    )}
  >
    <span
      className={cn(
        'absolute h-4 w-4 rounded-full bg-white shadow transition-all',
        // RTL: "on" sits at the leading (right) edge.
        active ? 'right-0.5' : 'right-[18px]',
      )}
    />
  </button>
);

/** An on/off form field: the label and a `StatusSwitch` on one row, the height of the other inputs. */
export const SwitchField = ({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) => (
  <div className="flex h-9 items-center justify-between gap-3 self-end rounded-lg border border-slate-200 bg-white px-3">
    <span className="text-[13px] font-medium text-slate-700">{label}</span>
    <StatusSwitch active={checked} label={label} onClick={() => onChange(!checked)} />
  </div>
);

/**
 * Row actions, with names a screen reader can tell apart.
 *
 * `subject` is appended to each label — «تعديل زين كاش» rather than a column
 * of identical «تعديل» buttons, which is what a non-visual reader otherwise
 * gets on a table of twenty rows.
 */
export const ActionButtons = ({
  onEdit,
  onDelete,
  subject,
}: {
  onEdit: () => void;
  onDelete: () => void;
  subject?: string;
}) => (
  <div className="flex items-center gap-3">
    <button
      type="button"
      onClick={onDelete}
      className="text-red-400 transition hover:text-red-600"
      aria-label={subject ? `حذف ${subject}` : 'حذف'}
    >
      <Trash2 className="h-4 w-4" />
    </button>
    <button
      type="button"
      onClick={onEdit}
      className="text-slate-400 transition hover:text-blue-500"
      aria-label={subject ? `تعديل ${subject}` : 'تعديل'}
    >
      <Pencil className="h-4 w-4" />
    </button>
  </div>
);

/**
 * The row's overflow menu — «⋮» and a portalled list of actions.
 *
 * Use it where `ActionButtons` runs out of room: more than two actions, or an
 * action that is not edit/delete. It lived privately in `DeliveryCompanies`
 * and the gateways table needed the same control, which is the moment a
 * private copy becomes two controls for one idea.
 *
 * **Portalled, and that is the whole difficulty.** The menu is mounted on
 * `document.body` rather than inside the row, because `TableShell`'s card is
 * `overflow-hidden` and its body is `overflow-x-auto`: a menu positioned
 * inside the table is *clipped* by those boundaries, not merely covered, so
 * no `z-index` rescues it. The case that breaks is the easy one to miss —
 * filter down to one row and the card is shorter than the menu, which then
 * loses its last item.
 *
 * Being `fixed` brings two things the absolute version got for free: it does
 * not move when anything scrolls, so any scroll closes it; and it would hang
 * off the bottom of the window on the last row, so it flips above the trigger
 * when there is no room below.
 */
const MENU_WIDTH = 192;
const MENU_GAP = 8;

export const RowMenu = ({
  children,
  label,
}: {
  children: (close: () => void) => ReactNode;
  /** Names the trigger — a column of identical «⋮» buttons otherwise. */
  label?: string;
}) => {
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<DOMRect | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  /**
   * Measure and place in the ref callback, not an effect.
   *
   * The flip has to know the menu's height, and that depends on how many
   * items the row offers — a provider with no integration behind it has one
   * fewer — so a guessed height would misplace it for some rows and not
   * others. Measuring in an effect and storing the answer in state would
   * re-render to move it; a ref callback runs during commit, before the
   * browser paints, so the menu is only ever drawn once and in the right
   * place.
   */
  const placeMenu = useCallback(
    (node: HTMLDivElement | null) => {
      menuRef.current = node;
      if (!node || !anchor) return;

      const flipUp =
        anchor.bottom + MENU_GAP + node.offsetHeight > window.innerHeight;

      node.style.top = flipUp ? '' : `${anchor.bottom + MENU_GAP}px`;
      node.style.bottom = flipUp
        ? `${window.innerHeight - anchor.top + MENU_GAP}px`
        : '';
    },
    [anchor],
  );

  useEffect(() => {
    if (!open) return;

    const close = () => setOpen(false);
    const onDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (menuRef.current?.contains(target)) return;
      if (triggerRef.current?.contains(target)) return;
      close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };

    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    // Capture, so the table's own horizontal scroll closes it too — a fixed
    // menu would otherwise sit still while the row it belongs to slides away.
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);

    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);

  const toggle = () => {
    if (open) {
      setOpen(false);
      return;
    }
    setAnchor(triggerRef.current?.getBoundingClientRect() ?? null);
    setOpen(true);
  };

  return (
    <>
      <button
        type="button"
        ref={triggerRef}
        onClick={toggle}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label ?? 'إجراءات'}
        className="grid size-7 place-items-center rounded-md text-slate-400 transition-all duration-150 hover:bg-slate-50 hover:text-slate-600 active:scale-90"
      >
        <MoreVertical className="h-4 w-4" />
      </button>

      {open &&
        anchor &&
        createPortal(
          <div
            ref={placeMenu}
            dir="rtl"
            role="menu"
            className="fixed z-[9998] w-44 overflow-hidden rounded-lg bg-white py-1 shadow-lg ring-1 ring-slate-200 animate-in fade-in zoom-in-95 duration-150"
            style={{
              // Below the trigger to begin with; `placeMenu` moves it above
              // when there is no room, before this is ever painted.
              top: anchor.bottom + MENU_GAP,
              // The trigger sits at the row's left edge in RTL, so the menu
              // hangs from the same edge; clamped so it cannot leave the window.
              left: Math.max(
                MENU_GAP,
                Math.min(anchor.left, window.innerWidth - MENU_WIDTH - MENU_GAP),
              ),
            }}
          >
            {children(() => setOpen(false))}
          </div>,
          document.body,
        )}
    </>
  );
};

export const MenuItem = ({
  icon,
  label,
  onClick,
  tone,
  disabled,
}: {
  icon: ReactNode;
  label: string;
  onClick: () => void;
  tone?: 'danger';
  disabled?: boolean;
}) => (
  <button
    type="button"
    role="menuitem"
    onClick={onClick}
    disabled={disabled}
    className={cn(
      'flex w-full items-center gap-2 px-3 py-2 text-right text-[13px] font-medium transition-colors duration-150 hover:bg-slate-50',
      tone === 'danger' ? 'text-red-600' : 'text-slate-600',
      disabled && 'cursor-not-allowed opacity-40 hover:bg-transparent',
    )}
  >
    {icon}
    {label}
  </button>
);

export const LoadingState = () => (
  <div className="page-shell space-y-4 bg-[#f8fafc] text-right" dir="rtl">
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-3">
        <Skeleton className="size-9 rounded-lg" />
        <div className="space-y-2">
          <Skeleton className="h-7 w-40" />
          <Skeleton className="h-4 w-56 max-w-full" />
        </div>
      </div>
      <Skeleton className="h-9 w-full rounded-lg sm:w-32" />
    </div>
    <div className="grid grid-cols-2 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: 4 }).map((_, index) => (
        <div key={index} className="rounded-xl border bg-card p-5 shadow-sm">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div className="space-y-2">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-3 w-32" />
            </div>
            <Skeleton className="size-10 rounded-xl" />
          </div>
          <Skeleton className="h-8 w-20" />
        </div>
      ))}
    </div>
    <div className="rounded-xl border bg-card p-5 shadow-sm">
      <div className="mb-4 space-y-2">
        <Skeleton className="h-5 w-36" />
        <Skeleton className="h-4 w-48" />
      </div>
      <Skeleton className="h-64 w-full rounded-xl" />
    </div>
  </div>
);

export const EmptyState = ({ title, action }: { title: string; action?: ReactNode }) => (
  <div className="p-6 text-center sm:p-8">
    <p className="text-[13px] font-medium text-slate-500">{title}</p>
    {action && <div className="mt-4 flex justify-center">{action}</div>}
  </div>
);

export const preventSubmitClose = (handler: (event: FormEvent) => void) => handler;
