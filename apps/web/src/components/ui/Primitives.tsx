import type { ReactNode } from 'react';

export function Skeleton({ height = 20, width = '100%' }: { height?: number; width?: string | number }) {
  return <div className="skeleton" style={{ height, width }} aria-hidden="true" />;
}

export interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="empty-state">
      <div className="empty-state-icon">{icon}</div>
      <strong className="panel-title">{title}</strong>
      <p className="muted small-text" style={{ maxWidth: 420, margin: 0 }}>
        {description}
      </p>
      {action && <div className="row-wrap">{action}</div>}
    </div>
  );
}

export interface ProgressBarProps {
  value: number;
  tone?: 'accent' | 'ok' | 'warn' | 'err';
  label?: string;
}

export function ProgressBar({ value, tone = 'accent', label }: ProgressBarProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  const toneClass = tone === 'accent' ? '' : `tone-${tone}`;
  return (
    <div
      className="progress-track"
      role="progressbar"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label ?? `${clamped}%`}
    >
      <div className={`progress-fill ${toneClass}`.trim()} style={{ width: `${clamped}%` }} />
    </div>
  );
}

export interface SwitchProps {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}

export function Switch({ label, hint, checked, onChange }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      className="toggle-row"
      onClick={() => onChange(!checked)}
    >
      <span>
        <span className="small-text" style={{ fontWeight: 600, display: 'block' }}>
          {label}
        </span>
        {hint && <span className="caption-text subtle">{hint}</span>}
      </span>
      <span className={`toggle-switch${checked ? ' on' : ''}`} aria-hidden="true">
        <span className="toggle-knob" />
      </span>
    </button>
  );
}

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  autoWidth = false,
}: {
  options: Array<SegmentedOption<T>>;
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
  autoWidth?: boolean;
}) {
  return (
    <div
      className={`segmented${autoWidth ? ' segmented-auto' : ''}`}
      role="group"
      aria-label={ariaLabel}
    >
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          className={`segmented-btn${value === opt.value ? ' active' : ''}`}
          aria-pressed={value === opt.value}
          onClick={() => onChange(opt.value)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="kbd">{children}</kbd>;
}

export function ScoreRing({ score, size = 68 }: { score: number; size?: number }) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const stroke = 6;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (clamped / 100) * circ;
  const color = clamped >= 85 ? 'var(--ok)' : clamped >= 65 ? 'var(--warn)' : 'var(--err-strong)';

  return (
    <div className="score-ring" style={{ width: size, height: size }} aria-label={`Quality score ${clamped} out of 100`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--border-strong)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeDasharray={circ}
          strokeDashoffset={offset}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <span className="score-ring-label">{clamped}</span>
    </div>
  );
}
