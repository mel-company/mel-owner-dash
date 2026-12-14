import type { ComponentType, ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Code2,
  Coins,
  CreditCard,
  Crown,
  Globe,
  Handshake,
  Headset,
  Inbox,
  Infinity as InfinityIcon,
  ReceiptText,
  Repeat,
  Route,
  Sparkles,
  Store,
  Truck,
  UserRound,
  Users,
} from 'lucide-react';
import { cn } from '@/lib/utils';

type Glyph = ComponentType<{ className?: string; strokeWidth?: number }>;

/**
 * What the empty section would have shown, so a page with several sections
 * (a chart, a ranked list, a table, a chat) gets a different drawing for each.
 */
export type EmptyKind = 'list' | 'bars' | 'trend' | 'ranked' | 'people' | 'ledger' | 'chat' | 'files' | 'clear';

/** Each page's own mark, picked from the route so every empty list gets one. */
const GLYPHS: Array<[RegExp, Glyph]> = [
  [/\/stores/, Store],
  [/\/subscriptions/, Repeat],
  [/\/accounting/, ReceiptText],
  [/\/payments/, CreditCard],
  [/\/financial-ai/, Coins],
  [/\/ai-generations/, Sparkles],
  [/\/unlimited-ai/, InfinityIcon],
  [/\/journey/, Route],
  [/\/partners/, Handshake],
  [/\/sales-team/, Users],
  [/\/employees/, UserRound],
  [/\/support/, Headset],
  [/\/developer/, Code2],
  [/\/domains/, Globe],
  [/\/delivery/, Truck],
  [/\/plans/, Crown],
];

const line = (x: number, y: number, w: number, strong = false) => (
  <rect x={x} y={y} width={w} height={strong ? 3.5 : 3} rx={strong ? 1.75 : 1.5} className={strong ? 'fill-zinc-200' : 'fill-zinc-100'} />
);

const BackCard = () => (
  <g transform="rotate(-7 60 52)">
    <rect x="22" y="20" width="84" height="60" rx="10" className="fill-zinc-50 stroke-zinc-200" strokeWidth="1.25" />
  </g>
);

const FrontCard = ({ children }: { children?: ReactNode }) => (
  <>
    <rect x="38" y="26" width="86" height="62" rx="10" className="fill-white stroke-zinc-300" strokeWidth="1.25" />
    {children}
  </>
);

/** The inside of each drawing; all share the same 150x104 frame and zinc palette. */
const SCENES: Record<EmptyKind, () => ReactNode> = {
  list: () => (
    <>
      <BackCard />
      <FrontCard>
        <rect x="50" y="40" width="10" height="10" rx="3" className="fill-zinc-100" />
        {line(66, 41, 44, true)}
        {line(66, 47, 28)}
        <rect x="50" y="58" width="10" height="10" rx="3" className="fill-zinc-100" />
        {line(66, 59, 38, true)}
        {line(66, 65, 22)}
      </FrontCard>
    </>
  ),
  people: () => (
    <>
      <BackCard />
      <FrontCard>
        <circle cx="55" cy="45" r="6" className="fill-zinc-100 stroke-zinc-200" strokeWidth="1" />
        {line(66, 41, 40, true)}
        {line(66, 47, 24)}
        <circle cx="55" cy="66" r="6" className="fill-zinc-100 stroke-zinc-200" strokeWidth="1" />
        {line(66, 62, 34, true)}
        {line(66, 68, 18)}
      </FrontCard>
    </>
  ),
  bars: () => (
    <>
      <BackCard />
      <FrontCard>
        {line(50, 36, 26, true)}
        <path d="M50 78h62" className="stroke-zinc-200" strokeWidth="1.25" strokeLinecap="round" />
        {[
          [52, 18],
          [64, 28],
          [76, 14],
          [88, 24],
          [100, 32],
        ].map(([x, h]) => (
          <rect key={x} x={x} y={76 - h} width="8" height={h} rx="2.5" className="fill-zinc-100 stroke-zinc-200" strokeWidth="1" />
        ))}
      </FrontCard>
    </>
  ),
  trend: () => (
    <>
      <BackCard />
      <FrontCard>
        {line(50, 36, 26, true)}
        <path d="M50 78h62" className="stroke-zinc-200" strokeWidth="1.25" strokeLinecap="round" />
        <path d="M50 70l14-8 12 5 14-15 10 4 12-12" className="stroke-zinc-300" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="3 3" />
        <circle cx="64" cy="62" r="2" className="fill-white stroke-zinc-300" strokeWidth="1.25" />
        <circle cx="90" cy="52" r="2" className="fill-white stroke-zinc-300" strokeWidth="1.25" />
        <circle cx="112" cy="44" r="2" className="fill-white stroke-zinc-300" strokeWidth="1.25" />
      </FrontCard>
    </>
  ),
  ranked: () => (
    <>
      <BackCard />
      <FrontCard>
        {[
          [40, 52],
          [52, 40],
          [64, 28],
          [76, 16],
        ].map(([y, w]) => (
          <g key={y}>
            {line(50, y - 1, 12)}
            <rect x={66} y={y - 2} width={w} height="5" rx="2.5" className="fill-zinc-100 stroke-zinc-200" strokeWidth="0.75" />
          </g>
        ))}
      </FrontCard>
    </>
  ),
  ledger: () => (
    <>
      <g transform="rotate(-7 60 52)">
        <rect x="24" y="22" width="78" height="58" rx="8" className="fill-zinc-50 stroke-zinc-200" strokeWidth="1.25" />
      </g>
      {/* receipt with a torn bottom edge */}
      <path
        d="M44 26h74a6 6 0 0 1 6 6v54l-5-3-5 3-5-3-5 3-5-3-5 3-5-3-5 3-5-3-5 3-5-3-5 3-5-3-5 3-5-3V32a6 6 0 0 1 6-6Z"
        className="fill-white stroke-zinc-300"
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
      {line(50, 36, 30, true)}
      {[48, 58, 68].map((y) => (
        <g key={y}>
          {line(50, y, 30)}
          {line(100, y, 16, true)}
        </g>
      ))}
    </>
  ),
  chat: () => (
    <>
      <path d="M26 30h56a8 8 0 0 1 8 8v16a8 8 0 0 1-8 8H40l-8 7v-7h-6a8 8 0 0 1-8-8V38a8 8 0 0 1 8-8Z" className="fill-zinc-50 stroke-zinc-200" strokeWidth="1.25" strokeLinejoin="round" />
      {line(28, 41, 40, true)}
      {line(28, 48, 26)}
      <path d="M68 52h50a8 8 0 0 1 8 8v12a8 8 0 0 1-8 8h-4v7l-8-7H68a8 8 0 0 1-8-8V60a8 8 0 0 1 8-8Z" className="fill-white stroke-zinc-300" strokeWidth="1.25" strokeLinejoin="round" />
      {line(70, 62, 44, true)}
      {line(70, 69, 28)}
    </>
  ),
  files: () => (
    <>
      <g transform="rotate(-8 64 56)">
        <rect x="34" y="22" width="56" height="66" rx="7" className="fill-zinc-50 stroke-zinc-200" strokeWidth="1.25" />
      </g>
      <path d="M58 24h34l14 14v44a6 6 0 0 1-6 6H58a6 6 0 0 1-6-6V30a6 6 0 0 1 6-6Z" className="fill-white stroke-zinc-300" strokeWidth="1.25" strokeLinejoin="round" />
      <path d="M92 24v10a4 4 0 0 0 4 4h10" className="stroke-zinc-300" strokeWidth="1.25" strokeLinejoin="round" />
      {line(60, 46, 36, true)}
      {line(60, 54, 30)}
      {line(60, 62, 34)}
      {line(60, 70, 20)}
    </>
  ),
  clear: () => (
    <>
      <BackCard />
      <FrontCard>
        <circle cx="81" cy="57" r="14" className="fill-zinc-50 stroke-zinc-200" strokeWidth="1.25" />
        <path d="M74.5 57.5l4.5 4.5 8.5-9" className="stroke-zinc-400" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
      </FrontCard>
    </>
  ),
};

/**
 * A small empty-state drawing, drawn in code in zinc only so it sits quietly in
 * the Warid ops palette: a scene for what the section holds (`kind`) and an
 * outlined icon badge (the route's mark unless `icon` is given).
 */
export const EmptyArt = ({ icon, kind = 'list', size = 'md' }: { icon?: Glyph; kind?: EmptyKind; size?: 'md' | 'sm' }) => {
  const { pathname } = useLocation();
  const Icon = icon ?? GLYPHS.find(([re]) => re.test(pathname))?.[1] ?? Inbox;
  const small = size === 'sm';

  return (
    <div className={cn('relative mx-auto', small ? 'h-[78px] w-[112px]' : 'h-[104px] w-[150px]')} aria-hidden="true">
      <svg viewBox="0 0 150 104" className="absolute inset-0 size-full" fill="none">
        <ellipse cx="75" cy="94" rx="58" ry="7" className="fill-zinc-100" />
        {SCENES[kind]()}
        {/* sparkles */}
        <path d="M132 18v8M128 22h8" className="stroke-zinc-300" strokeWidth="1.25" strokeLinecap="round" />
        <path d="M14 70v6M11 73h6" className="stroke-zinc-200" strokeWidth="1.25" strokeLinecap="round" />
        <circle cx="20" cy="30" r="2" className="fill-zinc-200" />
      </svg>
      <span
        className={cn(
          'absolute right-1 top-1 grid place-items-center rounded-full bg-white text-zinc-500 shadow-sm ring-1 ring-zinc-200',
          small ? 'size-8' : 'size-10',
        )}
      >
        <Icon className={small ? 'size-[15px]' : 'size-[18px]'} strokeWidth={1.6} />
      </span>
    </div>
  );
};
