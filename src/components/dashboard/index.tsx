import {
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentType,
  type FormEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { ArrowDownRight, ArrowUpRight, ChevronLeft, ChevronRight, Clock3, Store as StoreGlyph, Loader2, MoreVertical, Pencil, Search, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { EmptyArt, type EmptyKind } from './EmptyArt';
export type { EmptyKind } from './EmptyArt';
import { FormPendingContext, ModalCloseContext, useModalClose, useModalExit, usePending } from './modal-state';

export type StatTone = 'blue' | 'cyan' | 'teal' | 'amber' | 'rose' | 'violet' | 'emerald' | 'slate';

/**
 * `tone` is accepted for older callers but no longer colours anything: every
 * card's icon, label, figure and sub-line share one neutral palette so a row
 * of cards reads as one set (Ali, 2026-12-13).
 */

export const PageIcon = ({ children, className }: { children: ReactNode; className?: string }) => (
  <div className={cn('grid size-8 shrink-0 place-items-center rounded-lg bg-zinc-100 text-zinc-500 [&_svg]:size-4', className)}>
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
  // Warid ops header: small title, one subtitle sentence, actions at the
  // end. `icon` is accepted for older callers and not drawn.
  <div className="flex flex-wrap items-end justify-between gap-4" dir="rtl" data-icon={icon ? '' : undefined}>
    <div className="min-w-0 text-start">
      <h1 className="truncate text-xl font-semibold tracking-tight text-ink">{title}</h1>
      <p className="mt-1 text-sm text-zinc-500">{description}</p>
    </div>
    {action && <div className="flex w-full shrink-0 items-center gap-2 sm:w-auto [&_button]:w-full sm:[&_button]:w-auto">{action}</div>}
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
    className={cn('h-8 gap-1.5 rounded-xl border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 shadow-none transition hover:bg-zinc-50 active:scale-[0.97] [&_svg]:size-3.5', className)}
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
      'h-8 gap-1.5 rounded-xl bg-ink px-3 text-xs font-medium text-white shadow-none transition hover:bg-ink/90 active:scale-[0.97] [&_svg]:size-3.5',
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
/** `2,480,000 د.ع`: an amount with the Iraqi dinar after it. */
const MONEY_RE = /^\s*([-+]?[\d.,]+)\s*(د\.ع|دينار)\s*$/;
/** `$1,234.56` or `-$12.00`. */
const USD_RE = /^\s*(-?)\$([\d.,]+)\s*$/;

/**
 * A big figure. Money is drawn right to left so the currency sits at the end
 * of the amount (on its left), small and grey, as an Arabic reader expects;
 * a plain `dir=ltr` box put it before the number.
 */
export type MoneyTone = 'green' | 'amber' | 'red' | 'none';

/**
 * Money in a stat tile carries a small coloured arrow (Ali 12-13: money needs
 * colour). Green up = money in, red down = money out or lost, amber = waiting.
 * Money defaults to green; pass a tone where the figure is a cost or a debt.
 */
const TONE_ARROW: Record<Exclude<MoneyTone, 'none'>, { Icon: typeof ArrowUpRight; cls: string }> = {
  green: { Icon: ArrowUpRight, cls: 'bg-emerald-50 text-emerald-600' },
  amber: { Icon: Clock3, cls: 'bg-amber-50 text-amber-600' },
  red: { Icon: ArrowDownRight, cls: 'bg-red-50 text-red-600' },
};

export const Figure = ({ value, tone }: { value: ReactNode; tone?: MoneyTone }) => {
  const usd = typeof value === 'string' ? USD_RE.exec(value) : null;
  const m = typeof value === 'string' ? MONEY_RE.exec(value) : null;
  if (!m && !usd) return <>{value}</>;
  const negative = (usd ? usd[1] : m![1]).trim().startsWith('-');
  const t: MoneyTone = tone ?? (negative ? 'red' : 'green');
  const arrow = t === 'none' ? null : TONE_ARROW[t];
  return (
    <span dir="rtl" className="inline-flex items-center gap-1.5">
      {arrow && (
        <span className={cn('grid size-5 shrink-0 place-items-center rounded-md', arrow.cls)} aria-hidden>
          <arrow.Icon className="size-3.5" strokeWidth={2} />
        </span>
      )}
      {usd ? (
        <span dir="ltr" className="inline-flex items-baseline gap-0.5">
          <span className="text-sm font-normal text-zinc-400">{usd[1]}$</span>
          <span className="tabular-nums">{usd[2]}</span>
        </span>
      ) : (
        <span className="inline-flex items-baseline gap-1">
          <span dir="ltr" className="tabular-nums">{m![1]}</span>
          <span className="text-sm font-normal text-zinc-400">{m![2]}</span>
        </span>
      )}
    </span>
  );
};

/** Text that is not a figure: has a letter in it (Latin or Arabic), or is a link/node. */
const isWordValue = (value: ReactNode) => {
  if (typeof value === 'string') return !MONEY_RE.test(value) && /[A-Za-z\u0600-\u06FF]/.test(value);
  if (typeof value === 'number' || typeof value === 'bigint') return false;
  return value != null && typeof value !== 'boolean';
};

export const StatCard = ({ title, value, icon, tone = 'blue', hint, sub }: { title: string; value: ReactNode; icon: ReactNode; tone?: StatTone; hint?: ReactNode; sub?: ReactNode }) => {
  void tone; // kept for callers; tiles are neutral (Warid ops style)
  void icon; // stat tiles carry no icon: label, number, sub line
  const numericValue = !isWordValue(value);

  return (
    <div className="min-w-0 rounded-2xl border border-zinc-200/80 bg-white px-5 py-4 text-start">
      <p className="truncate text-xs text-zinc-500">{title}</p>
      <div className="mt-1.5 flex min-w-0 items-baseline gap-2">
        <span
          dir={numericValue ? 'ltr' : 'auto'}
          className={cn(
            'min-w-0 font-semibold tracking-tight text-ink',
            numericValue ? 'text-2xl tabular-nums' : 'text-base leading-6 wrap-anywhere',
          )}
        >
          <Figure value={value} />
        </span>
        {hint != null && hint !== false && (
          <span dir="ltr" className="text-[11px] font-medium tabular-nums text-emerald-600">{hint}</span>
        )}
      </div>
      {sub != null && sub !== false && <p className="mt-1 truncate text-xs text-zinc-400">{sub}</p>}
    </div>
  );
};

/**
 * Warid ops stat row: one panel, tiles split by hairlines. Label, big
 * number, one sub line. `cols` is the desktop column count; phones get two.
 */
export const StatStrip = ({
  items,
  cols = 4,
}: {
  items: Array<{ label: string; value: ReactNode; sub?: ReactNode; icon?: ReactNode; tone?: MoneyTone }>;
  cols?: 2 | 3 | 4 | 5;
}) => {
  const grid = { 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-3', 4: 'sm:grid-cols-4', 5: 'sm:grid-cols-3 lg:grid-cols-5' }[cols];
  return (
    <div className={cn('grid grid-cols-2 overflow-hidden rounded-2xl border border-zinc-200/80 bg-white', grid)}>
      {items.map((item) => (
        <div key={item.label} className="-mb-px -me-px min-w-0 border-e border-b border-zinc-100 px-5 py-4 text-start">
          <p className="truncate text-xs text-zinc-500">{item.label}</p>
          <p dir="ltr" className="mt-1.5 truncate text-end text-2xl font-semibold tracking-tight text-ink tabular-nums rtl:text-right">
            <Figure value={item.value} tone={item.tone} />
          </p>
          {item.sub != null && <p className="mt-1 truncate text-xs text-zinc-400">{item.sub}</p>}
        </div>
      ))}
    </div>
  );
};

/** A word with a small coloured dot before it. Never a dot without a word. */
export const StatusDot = ({ tone = 'idle', children }: { tone?: 'good' | 'warn' | 'bad' | 'idle' | 'info'; children: ReactNode }) => (
  <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs text-zinc-600">
    <span
      className={cn(
        'size-1.5 shrink-0 rounded-full',
        tone === 'good' && 'bg-emerald-500',
        tone === 'warn' && 'bg-amber-500',
        tone === 'bad' && 'bg-red-500',
        tone === 'info' && 'bg-brand-500',
        tone === 'idle' && 'bg-zinc-300',
      )}
    />
    {children}
  </span>
);

/** Segmented control: zinc track, the selected option on a white thumb. */
export const Segmented = <K extends string>({
  options,
  value,
  onChange,
  className,
}: {
  options: readonly { key: K; label: ReactNode; badge?: number }[];
  value: K;
  onChange: (key: K) => void;
  className?: string;
}) => (
  <div className={cn('inline-flex max-w-full gap-0.5 overflow-x-auto rounded-xl bg-zinc-100 p-1 [scrollbar-width:none]', className)} role="tablist">
    {options.map((o) => (
      <button
        key={o.key}
        type="button"
        role="tab"
        aria-selected={value === o.key}
        onClick={() => onChange(o.key)}
        className={cn(
          'inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all duration-200',
          value === o.key ? 'bg-white text-ink shadow-sm' : 'text-zinc-500 hover:text-zinc-900',
        )}
      >
        {o.label}
        {!!o.badge && (
          <span className="min-w-4 rounded-full bg-brand-600 px-1 text-center text-[10px] font-semibold leading-4 text-white tabular-nums">{o.badge}</span>
        )}
      </button>
    ))}
  </div>
);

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
  /** Tailwind background + foreground for the icon chip, e.g. `bg-zinc-100 text-zinc-700`. */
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
        <p className="text-[11px] font-medium text-zinc-400">{label}</p>
        <p className="mt-0.5 text-base font-medium leading-tight text-zinc-950">
          {value}
        </p>
        {hint && <p className="text-[11px] font-medium text-zinc-400">{hint}</p>}
        <div className="mt-auto flex justify-start pt-2">{chip}</div>
      </div>
    );
  }

  return (
    <div className="flex items-start justify-between gap-3 px-4 py-3">
      {chip}
      <div className="min-w-0 text-right">
        <p className="text-xs font-medium text-zinc-400">{label}</p>
        <p className="mt-0.5 truncate text-lg font-medium text-zinc-950">{value}</p>
        {hint && <p className="text-[11px] font-medium text-zinc-400">{hint}</p>}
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
  // Same order on every list page: the page's own controls (tabs, title) at
  // the start, and the search with its filter button grouped at the end.
  <div className="flex w-full flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
    <div className="flex flex-wrap items-center gap-2">{children}</div>
    <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:flex-nowrap">
      {(filterPanel || onFilterClick) && (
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
          'h-9 gap-1.5 rounded-xl border-zinc-200 px-3 text-xs font-medium shadow-none transition-all active:scale-95',
          filterCount > 0 && 'border-zinc-300 bg-zinc-100 text-zinc-900 hover:bg-zinc-100',
        )}
      >
        الفلاتر
        {filterCount > 0 && (
          <Badge className="rounded-full bg-zinc-700 px-1.5 py-0 text-[10px] text-white">
            +{filterCount}
          </Badge>
        )}
        <SlidersHorizontal
          className={cn('h-4 w-4 transition-transform duration-200', filtersOpen && 'rotate-180')}
        />
      </Button>
      )}
      {filterPanel &&
        filtersOpen &&
        anchor &&
        createPortal(
          <div
            ref={placePanel}
            dir="rtl"
            className="fixed z-[9998] w-64 rounded-lg bg-white p-3 shadow-lg ring-1 ring-zinc-200 animate-in fade-in zoom-in-95 duration-150"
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
      <div className="relative min-w-0 flex-1 sm:w-72 sm:flex-none">
        <Search className="absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
        <Input
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder={placeholder}
          className="h-9 rounded-xl border-zinc-200 bg-white pr-8 pl-3 text-[13px] shadow-none"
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
  <Card className="gap-0 overflow-hidden rounded-2xl border-zinc-200/80 py-0 shadow-none max-xl:overflow-visible max-xl:rounded-none max-xl:border-0 max-xl:bg-transparent">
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
  pageSizeOptions = [20, 50, 100],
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
  // Nothing to page through: hide the bar. Keep it when a bigger page size
  // was picked, so the user can switch back.
  if (totalPages <= 1 && pageSize <= Math.min(...pageSizeOptions)) return null;
  const pages = totalPages <= 5
    ? Array.from({ length: totalPages }, (_, index) => index + 1)
    : [1, 2, 3, '...', totalPages].filter((item, index, arr) => arr.indexOf(item) === index);

  return (
    <div className="flex flex-col-reverse gap-3 border-t border-zinc-100 px-3 py-2 text-xs text-zinc-500 sm:flex-row-reverse sm:items-center sm:justify-between sm:px-3">
      <label className="flex items-center justify-center gap-2 font-medium text-zinc-600 sm:justify-start">
        <span className="whitespace-nowrap">العناصر لكل صفحة</span>
        <select
          value={pageSize}
          onChange={(event) => onPageSizeChange(Number(event.target.value))}
          className="h-8 rounded-xl border border-zinc-200 bg-white px-3 font-medium text-zinc-700 outline-none"
        >
          {pageSizeOptions.map((option) => <option key={option} value={option}>{option}</option>)}
        </select>
      </label>
      <div className="flex flex-wrap items-center justify-center gap-1">
        {totalPages > 1 && (
          <Button
            type="button"
            variant="secondary"
            size="icon-sm"
            onClick={() => onPageChange(Math.max(1, page - 1))}
            disabled={page === 1}
            className="size-8 rounded-lg"
          >
            <ChevronRight className="h-4 w-4" />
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
              className={cn('size-8 rounded-lg text-xs font-medium tabular-nums', item === page && 'bg-zinc-100 text-zinc-900 ring-1 ring-zinc-300 hover:bg-zinc-100')}
            >
              {item}
            </Button>
          ) : (
            <span key={`dots-${index}`} className="px-1 font-medium text-zinc-400">…</span>
          )
        ))}
        {totalPages > 1 && (
          <Button
            type="button"
            variant="secondary"
            size="icon-sm"
            onClick={() => onPageChange(Math.min(totalPages, page + 1))}
            disabled={page === totalPages}
            className="size-8 rounded-lg"
          >
            <ChevronLeft className="h-4 w-4" />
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
        className="modal-backdrop fixed inset-0 z-9999 bg-zinc-900/30 backdrop-blur-[2px]"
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
            'drawer-panel fixed inset-x-0 bottom-0 z-10000 flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white px-5 py-5 shadow-2xl sm:inset-y-3 sm:left-3 sm:right-auto sm:max-h-none sm:rounded-3xl sm:px-6 sm:py-6',
            maxWidth
          )}
        >
          <div className="mb-4 flex shrink-0 items-start justify-between gap-3 border-b border-zinc-100 pb-3">
            <div className="flex min-w-0 items-center gap-3 sm:gap-4">
              <div className="min-w-0 text-right">
                <h2 className="text-lg font-semibold tracking-tight text-ink">{title}</h2>
                {subtitle && <p className="mt-1 text-sm text-zinc-500">{subtitle}</p>}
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
              className="size-8 shrink-0 rounded-xl text-zinc-400 hover:bg-zinc-100"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">{children}</div>
          {footer && <div className="shrink-0 border-t border-zinc-100 pt-3">{footer}</div>}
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
        className="h-10 rounded-xl border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
      >
        {cancelLabel}
      </Button>
      <Button
        type="submit"
        disabled={busy}
        aria-busy={busy || undefined}
        className="h-10 min-w-24 rounded-xl bg-ink px-4 text-sm font-medium text-white hover:bg-ink/90 active:scale-[0.97] disabled:opacity-80"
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
      className="modal-backdrop fixed inset-0 z-9999 grid place-items-end bg-zinc-900/30 p-3 backdrop-blur-[2px] sm:place-items-center sm:p-6"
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
        className="modal-panel max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-6 text-right shadow-xl sm:p-8"
      >
        {preview && <div className="mb-4 flex min-h-24 items-center justify-center rounded-lg bg-red-50 p-3">{preview}</div>}
        <h2 className="text-lg font-semibold tracking-tight text-ink">{title}</h2>
        <p className="mt-1.5 text-sm leading-6 text-zinc-500">{description}</p>
        <div className="mt-6 flex justify-end gap-2">
          <Button type="button" variant="secondary" disabled={busy} onClick={() => requestClose()} className="h-10 rounded-xl border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-700 hover:bg-zinc-50">
            إلغاء
          </Button>
          <Button type="button" variant="destructive" disabled={busy} aria-busy={busy || undefined} onClick={() => void run(onConfirm)} className="h-10 rounded-xl px-4 text-sm font-medium active:scale-[0.97] disabled:opacity-80">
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
    <label className="mb-1.5 block text-xs text-zinc-600">{label}</label>
    <Input
      type={type}
      value={value ?? ''}
      placeholder={placeholder}
      required={required}
      onChange={(event) => onChange(event.target.value)}
      className="h-10 rounded-xl border-zinc-200 px-3 text-sm shadow-none focus-visible:border-zinc-300 focus-visible:ring-4 focus-visible:ring-zinc-100"
    />
  </div>
);

export const TextAreaField = ({ label, value, onChange, placeholder, rows = 5 }: { label: string; value: string | undefined; onChange: (value: string) => void; placeholder?: string; rows?: number }) => (
  <div>
    <label className="mb-1.5 block text-xs text-zinc-600">{label}</label>
    <textarea
      value={value ?? ''}
      placeholder={placeholder}
      rows={rows}
      onChange={(event) => onChange(event.target.value)}
      className="w-full resize-none rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm outline-none placeholder:text-zinc-400 focus:border-zinc-300 focus:ring-4 focus:ring-zinc-100"
    />
  </div>
);

export const SelectField = ({ label, value, options, onChange, required }: { label: string; value: string | number | undefined; options: Array<{ value: string | number; label: string }>; onChange: (value: string) => void; required?: boolean }) => (
  <div>
    <label className="mb-1.5 block text-xs text-zinc-600">{label}</label>
    <div className="relative">
      <select
        value={value ?? ''}
        required={required}
        onChange={(event) => onChange(event.target.value)}
        className="h-10 w-full appearance-none rounded-xl border border-zinc-200 bg-white px-3 text-sm text-zinc-700 outline-none focus:border-zinc-300 focus:ring-4 focus:ring-zinc-100"
      >
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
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
        <label className="block text-xs font-medium text-zinc-600">{label}</label>
        {hint ? <span className="text-xs text-zinc-400">{hint}</span> : null}
      </div>
      <div className="max-h-56 space-y-0.5 overflow-y-auto rounded-xl border border-zinc-200 bg-white p-2">
        {options.length === 0 ? (
          <p className="px-2 py-3 text-sm text-zinc-400">{empty}</p>
        ) : (
          options.map((option) => (
            <label
              key={option.id}
              className="flex cursor-pointer items-start gap-3 rounded-xl px-2 py-2 hover:bg-zinc-50"
            >
              <input
                type="checkbox"
                checked={selected.includes(option.id)}
                onChange={() => toggle(option.id)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-zinc-300 accent-ink"
              />
              <span className="min-w-0">
                <span className="block text-sm font-medium text-zinc-700">
                  {option.name}
                </span>
                {option.description ? (
                  <span className="block text-xs text-zinc-400">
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
  // Warid ops style: status is a small dot plus a word, never a coloured
  // fill. `dot` is kept for callers but every pill now draws one.
  void dot;
  const dots: Record<StatusTone, string> = {
    slate: 'bg-zinc-300',
    green: 'bg-emerald-500',
    red: 'bg-red-500',
    blue: 'bg-brand-500',
    violet: 'bg-zinc-400',
    amber: 'bg-amber-500',
  };

  return (
    <span className="inline-flex h-5 items-center gap-1.5 whitespace-nowrap text-xs font-medium text-zinc-600">
      <span aria-hidden className={cn('size-1.5 shrink-0 rounded-full', dots[tone])} />
      {children}
    </span>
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
    className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50 active:scale-[0.97]"
  >
    <span aria-hidden className={cn('size-1.5 rounded-full', active ? 'bg-emerald-500' : 'bg-zinc-300')} />
    {active ? 'مفعل' : 'معطل'}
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
      'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors',
      active ? 'bg-brand-600' : 'bg-zinc-200',
      disabled && 'cursor-not-allowed opacity-60',
    )}
  >
    <span
      className={cn(
        'absolute h-5 w-5 rounded-full bg-white shadow-sm transition-all duration-200',
        // RTL: "on" sits at the leading (right) edge.
        active ? 'right-0.5' : 'right-[22px]',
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
  <div className="flex h-10 items-center justify-between gap-3 self-end rounded-xl border border-zinc-200 bg-white px-3">
    <span className="text-[13px] font-medium text-zinc-700">{label}</span>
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
      className="text-zinc-400 transition hover:text-brand-600"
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
        className="grid size-7 place-items-center rounded-md text-zinc-400 transition-all duration-150 hover:bg-zinc-50 hover:text-zinc-600 active:scale-90"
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
            className="fixed z-[9998] w-44 overflow-hidden rounded-lg bg-white py-1 shadow-lg ring-1 ring-zinc-200 animate-in fade-in zoom-in-95 duration-150"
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
      'flex w-full items-center gap-2 px-3 py-2 text-right text-[13px] font-medium transition-colors duration-150 hover:bg-zinc-50',
      tone === 'danger' ? 'text-red-600' : 'text-zinc-600',
      disabled && 'cursor-not-allowed opacity-40 hover:bg-transparent',
    )}
  >
    {icon}
    {label}
  </button>
);

/** Skeleton rows for a list that is loading inside an already drawn page. */
export const TableSkeleton = ({ rows = 6, bare = false }: { rows?: number; bare?: boolean }) => (
  <div className={cn('overflow-hidden bg-white', !bare && 'rounded-2xl border border-zinc-200/80')} aria-busy="true">
    <div className="flex items-center gap-6 border-b border-zinc-100 bg-zinc-50/60 px-4 py-3">
      {[16, 24, 14, 20, 12].map((w, i) => <Skeleton key={i} className="h-2.5" style={{ width: `${w * 4}px` }} />)}
    </div>
    <div className="divide-y divide-zinc-100">
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="flex items-center gap-4 px-4 py-3.5">
          <Skeleton className="size-8 shrink-0 rounded-lg" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <Skeleton className="h-3 w-40 max-w-full" />
            <Skeleton className="h-2.5 w-24" />
          </div>
          <Skeleton className="hidden h-3 w-24 md:block" />
          <Skeleton className="hidden h-3 w-16 md:block" />
          <Skeleton className="h-3 w-14" />
        </div>
      ))}
    </div>
  </div>
);

/**
 * Skeleton for a section that is not a table: panels with a title and a few
 * label + bar rows, in the shape of `Panel` / `ShareRow` sections.
 */
export const SectionSkeleton = ({ panels = 1, rows = 4, stats = 0 }: { panels?: number; rows?: number; stats?: number }) => (
  <div className="space-y-4" aria-busy="true">
    {stats > 0 && (
      <div className="grid grid-cols-2 overflow-hidden rounded-2xl border border-zinc-200/80 bg-white sm:grid-cols-[repeat(var(--n),minmax(0,1fr))]" style={{ ['--n' as string]: stats }}>
        {Array.from({ length: stats }).map((_, index) => (
          <div key={index} className="space-y-3 border-zinc-100 px-5 py-4 [&:not(:last-child)]:border-l">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-6 w-14" />
          </div>
        ))}
      </div>
    )}
    <div className={cn('grid gap-4', panels > 1 && 'lg:grid-cols-2')}>
      {Array.from({ length: panels }).map((_, panel) => (
        <div key={panel} className="rounded-2xl border border-zinc-200/80 bg-white p-5">
          <Skeleton className="h-3.5 w-36" />
          <Skeleton className="mt-2 h-2.5 w-52 max-w-full" />
          <div className="mt-5 space-y-4">
            {Array.from({ length: rows }).map((_, row) => (
              <div key={row} className="space-y-2">
                <div className="flex justify-between gap-4">
                  <Skeleton className="h-3 w-24" />
                  <Skeleton className="h-3 w-14" />
                </div>
                <Skeleton className="h-1.5 w-full rounded-full" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  </div>
);

/**
 * Whole-page skeleton in the page's own shape: title, one stat strip, the
 * toolbar and the table. Used instead of a spinner while a page first loads.
 */
export const LoadingState = () => (
  <div className="page-shell space-y-6 text-right" dir="rtl" aria-busy="true">
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="space-y-2">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-3.5 w-56 max-w-full" />
      </div>
      <Skeleton className="h-8 w-full rounded-xl sm:w-32" />
    </div>
    <div className="grid grid-cols-2 overflow-hidden rounded-2xl border border-zinc-200/80 bg-white xl:grid-cols-4">
      {Array.from({ length: 4 }).map((_, index) => (
        <div key={index} className="space-y-3 border-zinc-100 px-5 py-4 [&:not(:last-child)]:border-l">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-6 w-20" />
        </div>
      ))}
    </div>
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <Skeleton className="h-4 w-32" />
      <div className="flex gap-2">
        <Skeleton className="h-9 w-20 rounded-xl" />
        <Skeleton className="h-9 flex-1 rounded-xl sm:w-72 sm:flex-none" />
      </div>
    </div>
    <TableSkeleton />
  </div>
);

/**
 * Empty section: a drawing for what the section holds (`kind`: list, bars,
 * trend, ranked, people, ledger, chat, files, clear) plus its title. `compact`
 * fits it inside a panel or chart box on a page with several sections.
 */
export const EmptyState = ({
  title,
  hint,
  action,
  kind,
  icon,
  compact,
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
  kind?: EmptyKind;
  icon?: ComponentType<{ className?: string; strokeWidth?: number }>;
  compact?: boolean;
}) => (
  <div className={compact ? 'px-4 py-5 text-center' : 'px-6 py-10 text-center sm:py-12'}>
    <EmptyArt kind={kind} icon={icon} size={compact ? 'sm' : 'md'} />
    <p className={cn('font-medium text-zinc-700', compact ? 'mt-3 text-xs' : 'mt-4 text-[13px]')}>{title}</p>
    {hint && <p className="mt-1 text-xs text-zinc-400">{hint}</p>}
    {action && <div className="mt-4 flex justify-center">{action}</div>}
  </div>
);

export const preventSubmitClose = (handler: (event: FormEvent) => void) => handler;

/**
 * The placeholder for a missing logo: an outlined icon on a zinc tile.
 * Ali (12-13): never letters for avatar or logo placeholders.
 */
export const IconMark = ({ icon: Icon, className }: { icon: ComponentType<{ className?: string; strokeWidth?: number }>; className?: string }) => (
  <span className={cn('grid size-8 shrink-0 place-items-center rounded-lg bg-zinc-100 text-zinc-400', className)}>
    <Icon className="size-[55%]" strokeWidth={1.6} />
  </span>
);

const storeAssetBase = import.meta.env.VITE_PUBLIC_URL || 'https://pub-fe6c304a027a4a3b9e3efb4fd3520dcf.r2.dev/';

/** A store's logo, or an outlined store icon when it has none (never a letter). */
export const StoreLogo = ({ logo, className }: { logo?: string | null; className?: string }) => {
  const [broken, setBroken] = useState(false);
  if (!logo || broken) return <IconMark icon={StoreGlyph} className={cn('size-7 rounded-md', className)} />;
  const src = /^(https?:)?\/\//.test(logo) || logo.startsWith('data:') || logo.startsWith('blob:')
    ? logo
    : `${storeAssetBase.replace(/\/+$/, '')}/${logo.replace(/^\/+/, '')}`;
  return (
    <img
      src={src}
      alt=""
      onError={() => setBroken(true)}
      className={cn('size-7 shrink-0 rounded-md object-cover ring-1 ring-zinc-200', className)}
    />
  );
};

/** A titled white panel (Warid ops): hairline border, rounded-2xl, optional action on the leading edge. */
export const Panel = ({ title, description, action, children, className }: { title: ReactNode; description?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) => (
  <section className={cn('rounded-2xl border border-zinc-200/80 bg-white p-5', className)}>
    <div className="mb-4 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-sm font-semibold text-ink">{title}</h2>
        {description && <p className="mt-0.5 text-xs text-zinc-500">{description}</p>}
      </div>
      {action}
    </div>
    {children}
  </section>
);

/** One ranked row: label, figure, share and a thin bar under them. */
export const ShareRow = ({ label, value, share, sub, color = '#2a78d6' }: { label: ReactNode; value: ReactNode; share: number; sub?: ReactNode; color?: string }) => (
  <li>
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <span className="min-w-0 truncate text-zinc-700">{label}</span>
      <span className="flex shrink-0 items-baseline gap-2">
        <bdi className="tabular-nums text-ink">{value}</bdi>
        {sub != null && <span className="text-xs tabular-nums text-zinc-400" dir="ltr">{sub}</span>}
      </span>
    </div>
    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-zinc-100">
      <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${Math.max(0, Math.min(100, share))}%`, background: color }} />
    </div>
  </li>
);
