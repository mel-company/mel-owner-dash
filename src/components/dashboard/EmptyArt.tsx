import type { ComponentType } from 'react';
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

type Glyph = ComponentType<{ className?: string; strokeWidth?: number }>;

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

/**
 * A small empty-state drawing: two stacked list cards with placeholder lines
 * and the page's outlined icon in a badge. Drawn in code, zinc only, so it
 * sits quietly in the Warid ops palette (no fills louder than zinc-100).
 */
export const EmptyArt = ({ icon }: { icon?: Glyph }) => {
  const { pathname } = useLocation();
  const Icon = icon ?? GLYPHS.find(([re]) => re.test(pathname))?.[1] ?? Inbox;

  return (
    <div className="relative mx-auto h-[104px] w-[150px]" aria-hidden="true">
      <svg viewBox="0 0 150 104" className="absolute inset-0 size-full" fill="none">
        <ellipse cx="75" cy="94" rx="58" ry="7" className="fill-zinc-100" />
        {/* back card */}
        <g transform="rotate(-7 60 52)">
          <rect x="22" y="20" width="84" height="60" rx="10" className="fill-zinc-50 stroke-zinc-200" strokeWidth="1.25" />
        </g>
        {/* front card */}
        <rect x="38" y="26" width="86" height="62" rx="10" className="fill-white stroke-zinc-300" strokeWidth="1.25" />
        <rect x="50" y="40" width="10" height="10" rx="3" className="fill-zinc-100" />
        <rect x="66" y="41" width="44" height="3.5" rx="1.75" className="fill-zinc-200" />
        <rect x="66" y="47" width="28" height="3" rx="1.5" className="fill-zinc-100" />
        <rect x="50" y="58" width="10" height="10" rx="3" className="fill-zinc-100" />
        <rect x="66" y="59" width="38" height="3.5" rx="1.75" className="fill-zinc-200" />
        <rect x="66" y="65" width="22" height="3" rx="1.5" className="fill-zinc-100" />
        {/* sparkles */}
        <path d="M132 18v8M128 22h8" className="stroke-zinc-300" strokeWidth="1.25" strokeLinecap="round" />
        <path d="M14 70v6M11 73h6" className="stroke-zinc-200" strokeWidth="1.25" strokeLinecap="round" />
        <circle cx="20" cy="30" r="2" className="fill-zinc-200" />
      </svg>
      <span className="absolute right-1 top-1 grid size-10 place-items-center rounded-full bg-white text-zinc-500 shadow-sm ring-1 ring-zinc-200">
        <Icon className="size-[18px]" strokeWidth={1.6} />
      </span>
    </div>
  );
};
