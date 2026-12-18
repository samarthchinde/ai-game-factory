import type { ProjectStatsResponse } from '../../api.js';
import { ChartIcon, InfoIcon } from '../ui/icons.js';
import { EmptyState, ProgressBar, Skeleton, Switch } from '../ui/Primitives.js';

export interface StatsTabProps {
  stats: ProjectStatsResponse | null;
  includePreview: boolean;
  onToggleIncludePreview: (next: boolean) => void;
}

function BreakdownList({ title, map }: { title: string; map: Record<string, number> }) {
  const entries = Object.entries(map).sort((a, b) => b[1] - a[1]);
  const total = entries.reduce((sum, [, v]) => sum + v, 0);
  if (entries.length === 0) return null;

  return (
    <div className="diag-card">
      <strong className="caption-text muted">{title}</strong>
      <div className="stack-xs">
        {entries.map(([key, count]) => {
          const pct = total > 0 ? Math.round((count / total) * 100) : 0;
          return (
            <div key={key} className="stack-xs">
              <div className="row-between caption-text">
                <span>{key}</span>
                <strong>
                  {count} ({pct}%)
                </strong>
              </div>
              <ProgressBar value={pct} label={`${key} ${pct}%`} />
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function StatsTab({ stats, includePreview, onToggleIncludePreview }: StatsTabProps) {
  if (!stats) {
    return (
      <div className="stack-sm">
        <div className="kpi-grid">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} height={68} />
          ))}
        </div>
        <Skeleton height={140} />
      </div>
    );
  }

  const maxPlays = Math.max(1, ...stats.dailySeries.map((d) => d.plays));
  const chartW = 520;
  const chartH = 120;
  const linePts = stats.dailySeries
    .map((d, idx) => {
      const x =
        stats.dailySeries.length === 1
          ? chartW / 2
          : (idx / (stats.dailySeries.length - 1)) * (chartW - 24) + 12;
      const y = chartH - 16 - (d.plays / maxPlays) * (chartH - 32);
      return `${x},${y}`;
    })
    .join(' ');
  const areaPts =
    stats.dailySeries.length > 0 ? `12,${chartH - 16} ${linePts} ${chartW - 12},${chartH - 16}` : '';

  return (
    <div className="stack-gap">
      <div style={{ maxWidth: 320 }}>
        <Switch
          label="Include Studio preview plays"
          hint="By default only external/portal plays are counted"
          checked={includePreview}
          onChange={onToggleIncludePreview}
        />
      </div>

      <div className="kpi-grid">
        <div className="kpi-card">
          <span className="caption-text muted">Total Plays</span>
          <strong className="kpi-value">{stats.plays}</strong>
        </div>
        <div className="kpi-card">
          <span className="caption-text muted">Completions</span>
          <strong className="kpi-value">{stats.completions}</strong>
        </div>
        <div className="kpi-card">
          <span className="caption-text muted">Completion Rate</span>
          <strong className="kpi-value">{Math.round(stats.completionRate * 100)}%</strong>
        </div>
        <div className="kpi-card">
          <span className="caption-text muted">Replay Rate</span>
          <strong className="kpi-value">{Math.round(stats.replayRate * 100)}%</strong>
        </div>
        <div className="kpi-card">
          <span className="caption-text muted">Avg Score</span>
          <strong className="kpi-value">{stats.averageScore}</strong>
        </div>
        <div className="kpi-card">
          <span className="caption-text muted">Avg Duration</span>
          <strong className="kpi-value">{stats.averageSessionDurationSeconds}s</strong>
        </div>
      </div>

      {stats.dailySeries.length > 0 ? (
        <div className="chart-box">
          <div className="row-between" style={{ marginBottom: 10 }}>
            <strong className="small-text">Daily Plays Trend</strong>
            <span className="caption-text muted">{stats.dailySeries.length} day(s)</span>
          </div>
          <svg
            viewBox={`0 0 ${chartW} ${chartH}`}
            style={{ width: '100%', height: 120, display: 'block' }}
            aria-label="Daily plays chart"
          >
            <polygon points={areaPts} fill="var(--accent-soft)" />
            <polyline
              fill="none"
              stroke="var(--accent)"
              strokeWidth="2.5"
              strokeLinejoin="round"
              points={linePts}
            />
          </svg>
        </div>
      ) : (
        <EmptyState
          icon={<ChartIcon size={22} />}
          title="No telemetry events yet"
          description="Play the game or share your portal link to collect anonymous session metrics."
        />
      )}

      <div className="diag-card-grid">
        <BreakdownList title="By Platform" map={stats.byPlatform} />
        <BreakdownList title="By Locale" map={stats.byLocale} />
        <BreakdownList title="By Device" map={stats.byDevice} />
      </div>

      {stats.insights.length > 0 && (
        <div className="banner banner-info">
          <div className="row-wrap">
            <InfoIcon size={16} />
            <div>
              <strong>Automated Insights</strong>
              <ul className="small-text muted" style={{ margin: '4px 0 0', paddingLeft: 18 }}>
                {stats.insights.map((ins) => (
                  <li key={ins}>{ins}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
