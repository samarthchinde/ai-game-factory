import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  cancelJob,
  createVersionExports,
  fetchExportTargets,
  fetchProjectAssets,
  fetchProjectDetail,
  fetchProjectReadiness,
  fetchProjectStats,
  fetchVersionExports,
  getUserName,
  patchVersionSpec,
  rebuildVersion,
  retryJob,
  reviseProject,
  submitReview,
  type AssetRecord,
  type ExportItem,
  type ExportTargetInfo,
  type ProjectDetailResponse,
  type ProjectStatsResponse,
  type PublishReadinessResponse,
  type VersionItem,
} from '../api.js';
import { PipelineMonitor } from '../components/PipelineMonitor.js';
import { PreviewPanel } from '../components/project/PreviewPanel.js';
import { PublishTab } from '../components/project/PublishTab.js';
import { RefineTab } from '../components/project/RefineTab.js';
import { ReviewTab } from '../components/project/ReviewTab.js';
import { SpecTab } from '../components/project/SpecTab.js';
import { StatsTab } from '../components/project/StatsTab.js';
import { TestsTab } from '../components/project/TestsTab.js';
import { VersionsTab } from '../components/project/VersionsTab.js';
import { QualitySummary } from '../components/QualitySummary.js';
import { CopyButton } from '../components/ui/Button.js';
import {
  ChartIcon,
  CheckIcon,
  CodeIcon,
  ExternalLinkIcon,
  HistoryIcon,
  RocketIcon,
  ShieldCheckIcon,
  SparklesIcon,
} from '../components/ui/icons.js';
import { Skeleton } from '../components/ui/Primitives.js';
import { StatusPill } from '../components/ui/StatusPill.js';
import { Tabs, type TabOption } from '../components/ui/Tabs.js';
import { useToast } from '../components/ui/Toast.js';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';
import { useJobStream } from '../hooks/useJobStream.js';

type TabKey = 'refine' | 'spec' | 'tests' | 'review' | 'versions' | 'publish' | 'stats';

export function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryJobId = searchParams.get('job');
  const { notify } = useToast();

  const [detail, setDetail] = useState<ProjectDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>('refine');
  const [selectedVersionNum, setSelectedVersionNum] = useState<number | null>(null);
  const [iframeKey, setIframeKey] = useState(0);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [rebuilding, setRebuilding] = useState(false);

  const [revising, setRevising] = useState(false);
  const [specText, setSpecText] = useState('');
  const [savingSpec, setSavingSpec] = useState(false);
  const [specServerError, setSpecServerError] = useState<string | null>(null);
  const [submittingReview, setSubmittingReview] = useState(false);

  const [exportTargets, setExportTargets] = useState<ExportTargetInfo[]>([]);
  const [exportsList, setExportsList] = useState<ExportItem[]>([]);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [assets, setAssets] = useState<AssetRecord[]>([]);
  const [readiness, setReadiness] = useState<PublishReadinessResponse | null>(null);
  const [stats, setStats] = useState<ProjectStatsResponse | null>(null);
  const [includePreview, setIncludePreview] = useState(false);

  useDocumentTitle(detail?.project.name ?? 'Project Studio');

  const loadDetail = useCallback(async () => {
    if (!id) return;
    try {
      const res = await fetchProjectDetail(id);
      setDetail(res);
      if (res.latestVersion) {
        setSelectedVersionNum((prev) => prev ?? res.latestVersion!.number);
        setSpecText(JSON.stringify(JSON.parse(res.latestVersion.specJson), null, 2));
      }
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load project');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const activeJobId = queryJobId ?? detail?.jobs[0]?.id ?? null;

  const handleJobTerminal = useCallback(
    (status: 'completed' | 'failed' | 'cancelled') => {
      void loadDetail();
      setIframeKey((k) => k + 1);
      if (status === 'completed') {
        notify({ title: 'Build completed & passed QA!', tone: 'ok' });
      } else if (status === 'failed') {
        notify({ title: 'Pipeline failed — check stage details', tone: 'err' });
      }
    },
    [loadDetail, notify],
  );

  const { job, setJob, steps, setSteps, sseStatus } = useJobStream(
    activeJobId,
    detail?.jobs[0] ?? null,
    detail?.latestJobSteps ?? [],
    handleJobTerminal,
  );

  useEffect(() => {
    const onMessage = (evt: MessageEvent) => {
      if (
        evt.data &&
        typeof evt.data === 'object' &&
        (evt.data as { type?: string }).type === 'gf:error'
      ) {
        const msg = (evt.data as { message?: string }).message ?? 'Game failed to initialize';
        setPreviewError(msg);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  useEffect(() => {
    fetchExportTargets()
      .then((res) => setExportTargets(res.targets))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!id || !detail?.latestVersion) return;
    const vNum = selectedVersionNum ?? detail.latestVersion.number;
    fetchVersionExports(id, vNum)
      .then((res) => setExportsList(res.exports))
      .catch(() => undefined);
  }, [id, detail, selectedVersionNum]);

  useEffect(() => {
    if (!id || activeTab !== 'stats') return;
    fetchProjectStats(id, includePreview)
      .then((res) => setStats(res))
      .catch(() => undefined);
  }, [id, activeTab, includePreview]);

  useEffect(() => {
    if (!id || activeTab !== 'publish') return;
    fetchProjectAssets(id)
      .then((res) => setAssets(res.assets))
      .catch(() => undefined);
    fetchProjectReadiness(id)
      .then((res) => setReadiness(res))
      .catch(() => undefined);
  }, [id, activeTab]);

  const activeVersion = useMemo(() => {
    if (!detail) return null;
    if (selectedVersionNum !== null) {
      return detail.versions.find((v) => v.number === selectedVersionNum) ?? detail.latestVersion;
    }
    return detail.latestVersion;
  }, [detail, selectedVersionNum]);

  const originalSpecText = useMemo(() => {
    if (!activeVersion) return '';
    try {
      return JSON.stringify(JSON.parse(activeVersion.specJson), null, 2);
    } catch {
      return activeVersion.specJson;
    }
  }, [activeVersion]);

  const specSummary = useMemo(() => {
    if (!activeVersion) return null;
    try {
      const parsed = JSON.parse(activeVersion.specJson) as {
        theme?: { artStyle?: string; animations?: { enabled?: boolean; intensity?: string } };
        audio?: { preset?: string; music?: { enabled?: boolean; genre?: string } };
        mechanic?: { type?: string };
        assets?: Array<{ status?: string }>;
      };
      return {
        mechanic: parsed.mechanic?.type ?? 'quiz',
        artStyle: parsed.theme?.artStyle ?? 'casual',
        assetCount: parsed.assets?.length ?? 0,
        audio: parsed.audio?.preset ?? 'playful',
        music: parsed.audio?.music?.enabled ? parsed.audio.music.genre : 'off',
      };
    } catch {
      return null;
    }
  }, [activeVersion]);

  async function handleRetryJob() {
    if (!activeJobId) return;
    const res = await retryJob(activeJobId);
    setSteps([]);
    setSearchParams({ job: res.jobId });
    notify({ title: 'Retrying pipeline job...', tone: 'info' });
  }

  async function handleRevise(instruction: string) {
    if (!id) return;
    setRevising(true);
    try {
      const res = await reviseProject(id, instruction, activeVersion?.number);
      setSteps([]);
      setSearchParams({ job: res.jobId });
      notify({ title: 'Revision job queued', tone: 'info' });
    } catch (err) {
      notify({
        title: 'Revision failed',
        description: err instanceof Error ? err.message : 'Unable to queue revision',
        tone: 'err',
      });
    } finally {
      setRevising(false);
    }
  }

  async function handleSaveSpec() {
    if (!id || !activeVersion) return;
    setSavingSpec(true);
    setSpecServerError(null);
    try {
      const parsed = JSON.parse(specText);
      const res = await patchVersionSpec(id, activeVersion.number, parsed);
      setSelectedVersionNum(res.version.number);
      await loadDetail();
      setIframeKey((k) => k + 1);
      notify({ title: `Saved as v${res.version.number}`, tone: 'ok' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save spec';
      setSpecServerError(msg);
      notify({ title: 'Spec validation failed', description: msg, tone: 'err' });
    } finally {
      setSavingSpec(false);
    }
  }

  async function handleRestoreVersion(v: VersionItem) {
    if (!id) return;
    const parsed = JSON.parse(v.specJson);
    const res = await patchVersionSpec(id, v.number, parsed);
    setSelectedVersionNum(res.version.number);
    await loadDetail();
    setIframeKey((k) => k + 1);
    notify({ title: `Restored v${v.number} as v${res.version.number}`, tone: 'ok' });
  }

  async function handleHumanReview(decision: 'approve' | 'changes_requested', notes: string) {
    if (!id || !activeVersion) return;
    setSubmittingReview(true);
    try {
      await submitReview(id, activeVersion.number, {
        decision,
        notes,
        reviewer: getUserName(),
      });
      await loadDetail();
      notify({
        title: decision === 'approve' ? 'Version approved for export' : 'Changes requested',
        tone: decision === 'approve' ? 'ok' : 'warn',
      });
    } finally {
      setSubmittingReview(false);
    }
  }

  async function handleRebuild() {
    if (!id || !activeVersion) return;
    setRebuilding(true);
    setPreviewError(null);
    try {
      await rebuildVersion(id, activeVersion.number);
      setIframeKey((k) => k + 1);
      await loadDetail();
      notify({ title: `Rebuilt v${activeVersion.number}`, tone: 'ok' });
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : 'Rebuild failed');
    } finally {
      setRebuilding(false);
    }
  }

  async function handleExport(targets: string[], rightsReviewed: boolean) {
    if (!id || !activeVersion) return;
    setExporting(true);
    setExportError(null);
    try {
      const res = await createVersionExports(id, activeVersion.number, {
        targets,
        rightsReviewed,
      });
      setExportsList((prev) => [...res.exports, ...prev]);
      notify({ title: `Exported ${res.exports.length} package(s)`, tone: 'ok' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Export failed';
      setExportError(msg);
      notify({ title: 'Export blocked', description: msg, tone: 'err' });
    } finally {
      setExporting(false);
    }
  }

  if (loading) {
    return (
      <div className="stack-gap">
        <Skeleton height={110} />
        <div className="detail-grid">
          <Skeleton height={540} />
          <Skeleton height={540} />
        </div>
      </div>
    );
  }

  if (error || !detail) {
    return (
      <section className="panel stack-sm">
        <p className="error-banner" role="alert">
          {error || 'Project not found'}
        </p>
        <div>
          <Link to="/projects" className="btn btn-secondary">
            Back to My Projects
          </Link>
        </div>
      </section>
    );
  }

  const playUrl =
    detail.playUrl && activeVersion
      ? detail.playUrl.replace(/\/\d+\/$/, `/${activeVersion.number}/`)
      : detail.playUrl;

  const tabItems: Array<TabOption<TabKey>> = [
    { key: 'refine', label: 'Refine', icon: <SparklesIcon size={14} /> },
    { key: 'spec', label: 'Spec', icon: <CodeIcon size={14} /> },
    {
      key: 'tests',
      label: 'Tests',
      icon: <ShieldCheckIcon size={14} />,
      count: detail.latestQa?.report.gates.length,
    },
    {
      key: 'review',
      label: 'Review',
      icon: <CheckIcon size={14} />,
      count: detail.reviews.length || undefined,
    },
    {
      key: 'versions',
      label: 'Versions',
      icon: <HistoryIcon size={14} />,
      count: detail.versions.length || undefined,
    },
    { key: 'publish', label: 'Publish', icon: <RocketIcon size={14} /> },
    { key: 'stats', label: 'Stats', icon: <ChartIcon size={14} /> },
  ];

  return (
    <div className="stack-gap page-enter">
      {/* Project Header */}
      <section className="panel stack-sm">
        <div className="row-between">
          <div style={{ minWidth: 0 }}>
            <div className="row-wrap">
              <h1 className="hero-heading" style={{ fontSize: '22px', margin: 0 }}>
                {detail.project.name}
              </h1>
              <StatusPill status={detail.project.status} />
            </div>
            <p className="muted small-text" style={{ margin: '4px 0 0' }}>
              {detail.project.prompt}
            </p>
          </div>

          <div className="row-wrap">
            {detail.versions.length > 0 && (
              <select
                className="studio-select"
                style={{ width: 'auto', minWidth: 110 }}
                aria-label="Select version"
                value={activeVersion?.number ?? ''}
                onChange={(e) => {
                  const num = Number(e.target.value);
                  const found = detail.versions.find((v) => v.number === num);
                  if (found) {
                    setSelectedVersionNum(found.number);
                    setSpecText(JSON.stringify(JSON.parse(found.specJson), null, 2));
                  }
                }}
              >
                {[...detail.versions].reverse().map((v) => (
                  <option key={v.id} value={v.number}>
                    v{v.number} ({v.source})
                  </option>
                ))}
              </select>
            )}
            {playUrl && (
              <>
                <CopyButton text={playUrl} label="Share Link" copiedLabel="Copied!" />
                <a
                  href={playUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-secondary btn-sm"
                >
                  <ExternalLinkIcon size={13} />
                  <span>Play</span>
                </a>
              </>
            )}
          </div>
        </div>

        {specSummary && (
          <div className="row-wrap">
            <span className="badge">Mechanic: {specSummary.mechanic}</span>
            <span className="badge">Art: {specSummary.artStyle}</span>
            <span className="badge">Assets: {specSummary.assetCount}</span>
            <span className="badge">
              Audio: {specSummary.audio} / Music: {specSummary.music}
            </span>
          </div>
        )}

        {(activeJobId || job || steps.length > 0) && (
          <PipelineMonitor
            job={job}
            steps={steps}
            sseStatus={sseStatus}
            onRetry={() => void handleRetryJob()}
            onCancel={() => {
              if (!activeJobId) return;
              void cancelJob(activeJobId).then((res) => setJob(res.job));
            }}
          />
        )}
      </section>

      {/* Split Pane: Live Preview + Inspector Tabs */}
      <div className={playUrl ? 'detail-grid' : 'stack-gap'}>
        {playUrl && (
          <PreviewPanel
            playUrl={playUrl}
            versionNumber={activeVersion?.number ?? 1}
            iframeKey={iframeKey}
            previewError={previewError}
            rebuilding={rebuilding}
            onReload={() => {
              setPreviewError(null);
              setIframeKey((k) => k + 1);
            }}
            onRebuild={() => void handleRebuild()}
            onError={setPreviewError}
          />
        )}

        <div className="stack-gap">
          <QualitySummary qa={detail.latestQa} />

          <section className="panel">
            <Tabs items={tabItems} activeKey={activeTab} onChange={setActiveTab} />

            {activeTab === 'refine' && (
              <RefineTab
                versions={detail.versions}
                revising={revising}
                onRevise={handleRevise}
              />
            )}

            {activeTab === 'spec' && (
              <SpecTab
                specText={specText}
                originalSpecText={originalSpecText}
                savingSpec={savingSpec}
                serverError={specServerError}
                onChangeSpecText={setSpecText}
                onSaveSpec={handleSaveSpec}
              />
            )}

            {activeTab === 'tests' && (
              <TestsTab
                projectId={detail.project.id}
                qa={detail.latestQa}
                activeVersion={activeVersion}
              />
            )}

            {activeTab === 'review' && (
              <ReviewTab
                reviews={detail.reviews}
                submitting={submittingReview}
                onSubmitReview={handleHumanReview}
              />
            )}

            {activeTab === 'versions' && (
              <VersionsTab
                versions={detail.versions}
                selectedVersionNum={activeVersion?.number ?? null}
                onOpenVersion={(v) => {
                  setSelectedVersionNum(v.number);
                  setSpecText(JSON.stringify(JSON.parse(v.specJson), null, 2));
                  notify({ title: `Switched preview to v${v.number}`, tone: 'info' });
                }}
                onRestoreVersion={handleRestoreVersion}
              />
            )}

            {activeTab === 'publish' && (
              <PublishTab
                versionNumber={activeVersion?.number ?? 1}
                playUrl={playUrl}
                exportTargets={exportTargets}
                exportsList={exportsList}
                assets={assets}
                readiness={readiness}
                exporting={exporting}
                exportError={exportError}
                onExport={handleExport}
              />
            )}

            {activeTab === 'stats' && (
              <StatsTab
                stats={stats}
                includePreview={includePreview}
                onToggleIncludePreview={setIncludePreview}
              />
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
