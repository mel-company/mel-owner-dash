import {
  Award01Icon,
  Briefcase01Icon,
  Building03Icon,
  ChartIncreaseIcon,
  CrownIcon,
  DiamondIcon,
  FlashIcon,
  GlobalIcon,
  Leaf01Icon,
  Rocket01Icon,
  StarIcon,
  Store01Icon,
} from '@hugeicons-pro/core-stroke-rounded';

/**
 * The icons a plan card can carry (mel-backend `src/plan/plan-icons.ts`).
 * mel.iq and mel-dashboard map the same keys to the same glyphs; keep the
 * lists in sync.
 */
export const PLAN_ICONS = [
  { key: 'leaf', label: 'ورقة', icon: Leaf01Icon },
  { key: 'rocket', label: 'صاروخ', icon: Rocket01Icon },
  { key: 'store', label: 'متجر', icon: Store01Icon },
  { key: 'building', label: 'مبنى', icon: Building03Icon },
  { key: 'crown', label: 'تاج', icon: CrownIcon },
  { key: 'diamond', label: 'ماسة', icon: DiamondIcon },
  { key: 'star', label: 'نجمة', icon: StarIcon },
  { key: 'flash', label: 'برق', icon: FlashIcon },
  { key: 'chart', label: 'نمو', icon: ChartIncreaseIcon },
  { key: 'briefcase', label: 'حقيبة', icon: Briefcase01Icon },
  { key: 'award', label: 'وسام', icon: Award01Icon },
  { key: 'globe', label: 'عالمي', icon: GlobalIcon },
] as const;

export type PlanIconKey = (typeof PLAN_ICONS)[number]['key'];

export const planIconFor = (key: string | null | undefined) =>
  PLAN_ICONS.find((entry) => entry.key === key)?.icon ?? null;
