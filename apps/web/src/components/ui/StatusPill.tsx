export type StatusTone = 'ok' | 'warn' | 'err' | 'info' | 'neutral';

const STATUS_MAP: Record<string, { label: string; tone: StatusTone }> = {
  ready_for_review: { label: 'Ready for review', tone: 'warn' },
  approved: { label: 'Approved', tone: 'ok' },
  approve: { label: 'Approved', tone: 'ok' },
  completed: { label: 'Completed', tone: 'ok' },
  pass: { label: 'Passed', tone: 'ok' },
  ready: { label: 'Ready', tone: 'ok' },
  connected: { label: 'Connected', tone: 'ok' },
  ok: { label: 'OK', tone: 'ok' },
  generating: { label: 'Generating', tone: 'info' },
  building: { label: 'Building', tone: 'info' },
  running: { label: 'Running', tone: 'info' },
  queued: { label: 'Queued', tone: 'info' },
  changes_requested: { label: 'Changes requested', tone: 'warn' },
  needs_review: { label: 'Needs review', tone: 'warn' },
  warn: { label: 'Warning', tone: 'warn' },
  fallback: { label: 'Fallback', tone: 'warn' },
  failed: { label: 'Failed', tone: 'err' },
  fail: { label: 'Failed', tone: 'err' },
  blocked: { label: 'Blocked', tone: 'err' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
  skipped: { label: 'Skipped', tone: 'neutral' },
  pending: { label: 'Pending', tone: 'neutral' },
  draft: { label: 'Draft', tone: 'neutral' },
  'manual - scaffold only': { label: 'Scaffold only', tone: 'warn' },
  'needs platform review - not auto-published': { label: 'Platform review', tone: 'info' },
};

export function formatStatus(status: string): { label: string; tone: StatusTone } {
  const key = status.trim().toLowerCase();
  const mapped = STATUS_MAP[key];
  if (mapped) return mapped;
  const fallbackLabel = key
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
  return { label: fallbackLabel || 'Unknown', tone: 'neutral' };
}

export interface StatusPillProps {
  status: string;
  label?: string;
  tone?: StatusTone;
  dot?: boolean;
  title?: string;
}

export function StatusPill({ status, label, tone, dot = true, title }: StatusPillProps) {
  const mapped = formatStatus(status);
  const finalTone = tone ?? mapped.tone;
  const finalLabel = label ?? mapped.label;
  return (
    <span className={`status-pill ${finalTone}`} title={title}>
      {dot && <span className="status-dot" aria-hidden="true" />}
      <span>{finalLabel}</span>
    </span>
  );
}
