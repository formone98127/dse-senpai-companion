import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function baseProps(size: number, props: IconProps) {
  const { size: _s, className, ...rest } = props;
  return {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true as const,
    className: className ? `shrink-0 ${className}` : 'shrink-0',
    ...rest,
  };
}

export function IconToday(props: IconProps) {
  return (
    <svg {...baseProps(props.size ?? 20, props)}>
      <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
      <path d="M8 7h8" />
      <path d="M8 11h6" />
    </svg>
  );
}

export function IconMap(props: IconProps) {
  return (
    <svg {...baseProps(props.size ?? 20, props)}>
      <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" />
      <line x1="9" y1="3" x2="9" y2="18" />
      <line x1="15" y1="6" x2="15" y2="21" />
    </svg>
  );
}

export function IconSenpais(props: IconProps) {
  return (
    <svg {...baseProps(props.size ?? 20, props)}>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" />
      <circle cx="17" cy="9" r="2.5" />
      <path d="M17 14c2.2 0 4 1.8 4 4.5" />
    </svg>
  );
}

export function IconCollection(props: IconProps) {
  return (
    <svg {...baseProps(props.size ?? 20, props)}>
      <rect x="3" y="4" width="18" height="16" rx="2.5" />
      <circle cx="8.5" cy="9.5" r="1.5" />
      <path d="m21 15-4.5-4.5a1.5 1.5 0 0 0-2.1 0L6 19" />
    </svg>
  );
}

export function IconHeart(props: IconProps) {
  return (
    <svg {...baseProps(props.size ?? 16, props)} fill="currentColor" stroke="none">
      <path d="M12 21.35 10.55 20.03C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35Z" />
    </svg>
  );
}

export function IconTicket(props: IconProps) {
  return (
    <svg {...baseProps(props.size ?? 16, props)}>
      <path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z" />
      <path d="M13 5v2" />
      <path d="M13 17v2" />
      <path d="M13 11v2" />
    </svg>
  );
}

export function IconShop(props: IconProps) {
  return (
    <svg {...baseProps(props.size ?? 16, props)}>
      <path d="M3 9h18l-1.5-5h-15Z" />
      <path d="M5 9v11h14V9" />
      <path d="M9 20v-6h6v6" />
    </svg>
  );
}

export function IconLock(props: IconProps) {
  return (
    <svg {...baseProps(props.size ?? 14, props)}>
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}

export function IconCheck(props: IconProps) {
  return (
    <svg {...baseProps(props.size ?? 14, props)}>
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

export function IconChevronLeft(props: IconProps) {
  return (
    <svg {...baseProps(props.size ?? 18, props)}>
      <polyline points="15 18 9 12 15 6" />
    </svg>
  );
}

export function IconChevronRight(props: IconProps) {
  return (
    <svg {...baseProps(props.size ?? 18, props)}>
      <polyline points="9 18 15 12 9 6" />
    </svg>
  );
}

export function IconChevronDown(props: IconProps) {
  return (
    <svg {...baseProps(props.size ?? 18, props)}>
      <polyline points="6 9 12 15 18 9" />
    </svg>
  );
}

export function IconBulb(props: IconProps) {
  return (
    <svg {...baseProps(props.size ?? 16, props)}>
      <path d="M9 18h6" />
      <path d="M10 22h4" />
      <path d="M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.3h6c0-1 .4-1.8 1-2.3A7 7 0 0 0 12 2Z" />
    </svg>
  );
}

export function IconClose(props: IconProps) {
  return (
    <svg {...baseProps(props.size ?? 18, props)}>
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

export function IconErrorCircle(props: IconProps) {
  return (
    <svg {...baseProps(props.size ?? 18, props)}>
      <circle cx="12" cy="12" r="9.5" />
      <line x1="15" y1="9" x2="9" y2="15" />
      <line x1="9" y1="9" x2="15" y2="15" />
    </svg>
  );
}

export function IconInfo(props: IconProps) {
  return (
    <svg {...baseProps(props.size ?? 16, props)}>
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="16" x2="12" y2="12" />
      <line x1="12" y1="8" x2="12.01" y2="8" />
    </svg>
  );
}

export function IconStar(props: IconProps & { filled?: boolean }) {
  const { filled, ...rest } = props;
  return (
    <svg
      {...baseProps(props.size ?? 18, rest)}
      fill={filled ? 'currentColor' : 'none'}
    >
      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
    </svg>
  );
}

export function IconReset(props: IconProps) {
  return (
    <svg {...baseProps(props.size ?? 16, props)}>
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <polyline points="3 3 3 8 8 8" />
    </svg>
  );
}

export function IconSearch(props: IconProps) {
  return (
    <svg {...baseProps(props.size ?? 16, props)}>
      <circle cx="11" cy="11" r="8" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  );
}

export function IconCrown(props: IconProps) {
  return (
    <svg {...baseProps(props.size ?? 16, props)}>
      <path d="m2 18 2-11 5 4 3-6 3 6 5-4 2 11Z" />
    </svg>
  );
}

export function IconBolt(props: IconProps) {
  return (
    <svg {...baseProps(props.size ?? 16, props)}>
      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
    </svg>
  );
}

/** 去除資料層文案前綴 emoji，保持 UI 潔淨無雜訊且保留原始條件與數值 */
export function stripUiEmoji(text: string): string {
  return text
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** 高對比學姐主色（確保在深色與淺色底板上對比皆 >= 6:1） */
const DARK_ACCENTS: Record<string, string> = {
  senpai_gentle_yumi: '#FCD34D',
  senpai_strict_chloe: '#A5B4FC',
  senpai_speed_kiki: '#6EE7B7',
  senpai_night_mina: '#C4B5FD',
  senpai_visual_sora: '#7DD3FC',
  senpai_system_rachel: '#FDE68A',
  senpai_hype_tasha: '#FDBA74',
  senpai_mind_vivi: '#F9A8D4',
};

const LIGHT_ACCENTS: Record<string, string> = {
  senpai_gentle_yumi: '#92400E',
  senpai_strict_chloe: '#3730A3',
  senpai_speed_kiki: '#065F46',
  senpai_night_mina: '#5B21B6',
  senpai_visual_sora: '#075985',
  senpai_system_rachel: '#854D0E',
  senpai_hype_tasha: '#9A3412',
  senpai_mind_vivi: '#9D174D',
};

export function senpaiAccentOnDark(senpaiId: string): string {
  return DARK_ACCENTS[senpaiId] ?? '#FCD34D';
}

export function senpaiAccentOnLight(senpaiId: string): string {
  return LIGHT_ACCENTS[senpaiId] ?? '#92400E';
}
