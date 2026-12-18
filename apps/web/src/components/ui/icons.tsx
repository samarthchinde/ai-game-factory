import type { SVGProps } from 'react';

export interface IconProps extends SVGProps<SVGSVGElement> {
  size?: number;
}

function Svg({ size = 16, children, ...rest }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {children}
    </svg>
  );
}

export const BrandMarkIcon = (p: IconProps) => (
  <Svg {...p} strokeWidth="2.2">
    <polygon points="12 2 21 7 21 17 12 22 3 17 3 7" />
    <circle cx="12" cy="12" r="3" />
  </Svg>
);

export const PlusIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 5v14M5 12h14" />
  </Svg>
);

export const HomeIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 10.5L12 3l9 7.5" />
    <path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5" />
  </Svg>
);

export const GridIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3" y="3" width="7" height="7" rx="1.5" />
    <rect x="14" y="3" width="7" height="7" rx="1.5" />
    <rect x="3" y="14" width="7" height="7" rx="1.5" />
    <rect x="14" y="14" width="7" height="7" rx="1.5" />
  </Svg>
);

export const ListIcon = (p: IconProps) => (
  <Svg {...p}>
    <line x1="8" y1="6" x2="21" y2="6" />
    <line x1="8" y1="12" x2="21" y2="12" />
    <line x1="8" y1="18" x2="21" y2="18" />
    <circle cx="4" cy="6" r="1" />
    <circle cx="4" cy="12" r="1" />
    <circle cx="4" cy="18" r="1" />
  </Svg>
);

export const LayersIcon = (p: IconProps) => (
  <Svg {...p}>
    <polygon points="12 2 2 7 12 12 22 7 12 2" />
    <polyline points="2 12 12 17 22 12" />
    <polyline points="2 17 12 22 22 17" />
  </Svg>
);

export const SettingsIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.09a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.09a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
  </Svg>
);

export const SparklesIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z" />
    <path d="M19 3v4M17 5h4M5 17v4M3 19h4" />
  </Svg>
);

export const SearchIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="11" cy="11" r="7" />
    <line x1="21" y1="21" x2="16.65" y2="16.65" />
  </Svg>
);

export const SunIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
  </Svg>
);

export const MoonIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
  </Svg>
);

export const MenuIcon = (p: IconProps) => (
  <Svg {...p}>
    <line x1="3" y1="6" x2="21" y2="6" />
    <line x1="3" y1="12" x2="21" y2="12" />
    <line x1="3" y1="18" x2="21" y2="18" />
  </Svg>
);

export const ChevronLeftIcon = (p: IconProps) => (
  <Svg {...p}>
    <polyline points="15 18 9 12 15 6" />
  </Svg>
);

export const ChevronRightIcon = (p: IconProps) => (
  <Svg {...p}>
    <polyline points="9 18 15 12 9 6" />
  </Svg>
);

export const ChevronDownIcon = (p: IconProps) => (
  <Svg {...p}>
    <polyline points="6 9 12 15 18 9" />
  </Svg>
);

export const CloseIcon = (p: IconProps) => (
  <Svg {...p}>
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </Svg>
);

export const CheckIcon = (p: IconProps) => (
  <Svg {...p}>
    <polyline points="20 6 9 17 4 12" />
  </Svg>
);

export const AlertIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
    <line x1="12" y1="9" x2="12" y2="13" />
    <line x1="12" y1="17" x2="12.01" y2="17" />
  </Svg>
);

export const RefreshIcon = (p: IconProps) => (
  <Svg {...p}>
    <polyline points="23 4 23 10 17 10" />
    <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
  </Svg>
);

export const PlayIcon = (p: IconProps) => (
  <Svg {...p}>
    <polygon points="5 3 19 12 5 21 5 3" />
  </Svg>
);

export const CopyIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="9" y="9" width="13" height="13" rx="2" />
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
  </Svg>
);

export const ExternalLinkIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
    <polyline points="15 3 21 3 21 9" />
    <line x1="10" y1="14" x2="21" y2="3" />
  </Svg>
);

export const CpuIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="4" y="4" width="16" height="16" rx="2" />
    <rect x="9" y="9" width="6" height="6" />
    <path d="M9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3" />
  </Svg>
);

export const ShieldCheckIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    <polyline points="9 12 11 14 15 10" />
  </Svg>
);

export const CodeIcon = (p: IconProps) => (
  <Svg {...p}>
    <polyline points="16 18 22 12 16 6" />
    <polyline points="8 6 2 12 8 18" />
  </Svg>
);

export const HistoryIcon = (p: IconProps) => (
  <Svg {...p}>
    <polyline points="1 4 1 10 7 10" />
    <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" />
    <polyline points="12 7 12 12 15 14" />
  </Svg>
);

export const RocketIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z" />
    <path d="M12 15l-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z" />
  </Svg>
);

export const ChartIcon = (p: IconProps) => (
  <Svg {...p}>
    <line x1="18" y1="20" x2="18" y2="10" />
    <line x1="12" y1="20" x2="12" y2="4" />
    <line x1="6" y1="20" x2="6" y2="14" />
  </Svg>
);

export const PhoneIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="6" y="2" width="12" height="20" rx="2" />
    <line x1="12" y1="18" x2="12.01" y2="18" />
  </Svg>
);

export const MonitorIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="2" y="3" width="20" height="14" rx="2" />
    <line x1="8" y1="21" x2="16" y2="21" />
    <line x1="12" y1="17" x2="12" y2="21" />
  </Svg>
);

export const MaximizeIcon = (p: IconProps) => (
  <Svg {...p}>
    <polyline points="15 3 21 3 21 9" />
    <polyline points="9 21 3 21 3 15" />
    <line x1="21" y1="3" x2="14" y2="10" />
    <line x1="3" y1="21" x2="10" y2="14" />
  </Svg>
);

export const KeyboardIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="2" y="4" width="20" height="16" rx="2" />
    <path d="M6 8h.01M10 8h.01M14 8h.01M18 8h.01M8 12h.01M12 12h.01M16 12h.01M7 16h10" />
  </Svg>
);

export const GamepadIcon = (p: IconProps) => (
  <Svg {...p}>
    <line x1="6" y1="12" x2="10" y2="12" />
    <line x1="8" y1="10" x2="8" y2="14" />
    <line x1="15" y1="13" x2="15.01" y2="13" />
    <line x1="18" y1="11" x2="18.01" y2="11" />
    <rect x="2" y="6" width="20" height="12" rx="4" />
  </Svg>
);

export const PaletteIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="13.5" cy="6.5" r=".5" fill="currentColor" />
    <circle cx="17.5" cy="10.5" r=".5" fill="currentColor" />
    <circle cx="8.5" cy="7.5" r=".5" fill="currentColor" />
    <circle cx="6.5" cy="12.5" r=".5" fill="currentColor" />
    <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.93 0 1.5-.67 1.5-1.5 0-.39-.15-.74-.39-1.01-.23-.26-.38-.61-.38-.99 0-.83.67-1.5 1.5-1.5H16c3.31 0 6-2.69 6-6 0-4.96-4.49-9-10-9z" />
  </Svg>
);

export const DownloadIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="7 10 12 15 17 10" />
    <line x1="12" y1="15" x2="12" y2="3" />
  </Svg>
);

export const InfoIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="10" />
    <line x1="12" y1="16" x2="12" y2="12" />
    <line x1="12" y1="8" x2="12.01" y2="8" />
  </Svg>
);

export const GlobeIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="10" />
    <line x1="2" y1="12" x2="22" y2="12" />
    <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
  </Svg>
);

/** Decorative inline SVG illustrations for starter templates & game covers */
export function MechanicArt({ mechanic, className }: { mechanic: string; className?: string }) {
  switch (mechanic) {
    case 'quiz':
      return (
        <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
          <rect x="16" y="18" width="88" height="26" rx="8" fill="#f59e0b" fillOpacity="0.32" stroke="#f59e0b" strokeOpacity="0.6" />
          <rect x="16" y="54" width="40" height="22" rx="6" fill="#ffffff" fillOpacity="0.16" />
          <rect x="64" y="54" width="40" height="22" rx="6" fill="#22c55e" fillOpacity="0.35" stroke="#22c55e" />
          <rect x="16" y="84" width="40" height="22" rx="6" fill="#ffffff" fillOpacity="0.12" />
          <rect x="64" y="84" width="40" height="22" rx="6" fill="#ffffff" fillOpacity="0.12" />
        </svg>
      );
    case 'dodge':
      return (
        <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
          <circle cx="30" cy="24" r="10" fill="#ef4444" fillOpacity="0.55" />
          <circle cx="88" cy="36" r="12" fill="#ef4444" fillOpacity="0.45" />
          <polygon points="58,18 66,34 50,34" fill="#facc15" fillOpacity="0.7" />
          <rect x="44" y="82" width="32" height="24" rx="10" fill="#f59e0b" fillOpacity="0.8" />
        </svg>
      );
    case 'stack':
      return (
        <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
          <rect x="18" y="86" width="84" height="18" rx="4" fill="#ea580c" fillOpacity="0.65" />
          <rect x="24" y="64" width="72" height="18" rx="4" fill="#f59e0b" fillOpacity="0.7" />
          <rect x="30" y="42" width="60" height="18" rx="4" fill="#fbbf24" fillOpacity="0.75" />
          <rect x="42" y="20" width="48" height="16" rx="4" fill="#38bdf8" fillOpacity="0.6" />
        </svg>
      );
    case 'match':
      return (
        <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
          <rect x="18" y="20" width="36" height="36" rx="8" fill="#10b981" fillOpacity="0.45" stroke="#10b981" />
          <rect x="64" y="20" width="36" height="36" rx="8" fill="#ffffff" fillOpacity="0.14" />
          <rect x="18" y="66" width="36" height="36" rx="8" fill="#ffffff" fillOpacity="0.14" />
          <rect x="64" y="66" width="36" height="36" rx="8" fill="#10b981" fillOpacity="0.45" stroke="#10b981" />
        </svg>
      );
    case 'guess':
      return (
        <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
          <circle cx="60" cy="48" r="28" fill="#3b82f6" fillOpacity="0.3" stroke="#60a5fa" strokeWidth="2.5" />
          <text x="60" y="58" textAnchor="middle" fill="#e0f2fe" fontSize="30" fontWeight="800">?</text>
          <rect x="24" y="88" width="72" height="12" rx="6" fill="#60a5fa" fillOpacity="0.45" />
        </svg>
      );
    case 'draw':
      return (
        <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
          <path d="M22 86 C36 30, 62 96, 98 34" fill="none" stroke="#ec4899" strokeWidth="7" strokeLinecap="round" />
          <circle cx="98" cy="34" r="8" fill="#facc15" />
        </svg>
      );
    case 'prototype3d':
      return (
        <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
          <polygon points="60,16 98,38 98,82 60,104 22,82 22,38" fill="#06b6d4" fillOpacity="0.25" stroke="#22d3ee" strokeWidth="2.5" />
          <line x1="60" y1="16" x2="60" y2="60" stroke="#22d3ee" strokeWidth="2" />
          <line x1="60" y1="60" x2="98" y2="82" stroke="#22d3ee" strokeWidth="2" />
          <line x1="60" y1="60" x2="22" y2="82" stroke="#22d3ee" strokeWidth="2" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
          <polygon points="60,18 96,39 96,81 60,102 24,81 24,39" fill="#f59e0b" fillOpacity="0.25" stroke="#f59e0b" strokeWidth="2" />
          <circle cx="60" cy="60" r="14" fill="#f59e0b" fillOpacity="0.6" />
        </svg>
      );
  }
}

export const MECHANIC_GRADIENTS: Record<string, string> = {
  quiz: 'linear-gradient(135deg, rgba(245, 158, 11, 0.3), rgba(17, 20, 26, 0.96))',
  guess: 'linear-gradient(135deg, rgba(59, 130, 246, 0.3), rgba(17, 20, 26, 0.96))',
  match: 'linear-gradient(135deg, rgba(16, 185, 129, 0.3), rgba(17, 20, 26, 0.96))',
  dodge: 'linear-gradient(135deg, rgba(239, 68, 68, 0.3), rgba(17, 20, 26, 0.96))',
  stack: 'linear-gradient(135deg, rgba(234, 88, 12, 0.32), rgba(17, 20, 26, 0.96))',
  draw: 'linear-gradient(135deg, rgba(236, 72, 153, 0.28), rgba(17, 20, 26, 0.96))',
  prototype3d: 'linear-gradient(135deg, rgba(6, 182, 212, 0.32), rgba(17, 20, 26, 0.96))',
};
