import crypto from 'node:crypto';
import type { AssetManifestEntry } from '@ai-game-factory/gdl';
import type { QAReport } from '@ai-game-factory/qa';
import type { SqliteDb } from '../db/connection.js';

export interface JobRecord {
  id: string;
  projectId: string;
  kind: string;
  status: string;
  error: string | null;
  createdAt: string;
  finishedAt: string | null;
}

export interface JobStepRecord {
  id: string;
  jobId: string;
  name: string;
  status: string;
  attempts: number;
  startedAt: string | null;
  finishedAt: string | null;
  detailJson: string | null;
}

export interface QaReportRecord {
  id: string;
  buildId: string;
  passed: boolean;
  report: QAReport;
  createdAt: string;
}

export interface ReviewRecord {
  id: string;
  versionId: string;
  decision: string;
  notes: string | null;
  reviewer: string;
  createdAt: string;
}

export interface ExportRecord {
  id: string;
  versionId: string;
  target: string;
  path: string;
  status: string;
  notesJson: string | null;
  createdAt: string;
}

export class SqlitePipelineRepository {
  constructor(private readonly db: SqliteDb) {}

  markInterruptedJobs(): number {
    const now = new Date().toISOString();
    const res = this.db
      .prepare(
        `UPDATE jobs SET status = 'failed', error = 'interrupted', finished_at = ?
         WHERE status IN ('queued', 'running')`,
      )
      .run(now);
    return res.changes;
  }

  createJob(projectId: string, kind: string): JobRecord {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const projRow = this.db
      .prepare('SELECT owner_id FROM projects WHERE id = ?')
      .get(projectId) as { owner_id: string | null } | undefined;
    const ownerId = projRow?.owner_id ?? null;
    this.db
      .prepare(
        `INSERT INTO jobs (id, project_id, owner_id, kind, status, error, created_at, finished_at)
         VALUES (?, ?, ?, ?, 'queued', NULL, ?, NULL)`,
      )
      .run(id, projectId, ownerId, kind, now);
    return { id, projectId, kind, status: 'queued', error: null, createdAt: now, finishedAt: null };
  }

  getJob(id: string): JobRecord | null {
    const row = this.db
      .prepare('SELECT id, project_id, kind, status, error, created_at, finished_at FROM jobs WHERE id = ?')
      .get(id) as
      | {
          id: string;
          project_id: string;
          kind: string;
          status: string;
          error: string | null;
          created_at: string;
          finished_at: string | null;
        }
      | undefined;
    if (!row) return null;
    return {
      id: row.id,
      projectId: row.project_id,
      kind: row.kind,
      status: row.status,
      error: row.error,
      createdAt: row.created_at,
      finishedAt: row.finished_at,
    };
  }

  listJobsByProject(projectId: string): JobRecord[] {
    const rows = this.db
      .prepare(
        'SELECT id, project_id, kind, status, error, created_at, finished_at FROM jobs WHERE project_id = ? ORDER BY created_at DESC',
      )
      .all(projectId) as Array<{
      id: string;
      project_id: string;
      kind: string;
      status: string;
      error: string | null;
      created_at: string;
      finished_at: string | null;
    }>;
    return rows.map((row) => ({
      id: row.id,
      projectId: row.project_id,
      kind: row.kind,
      status: row.status,
      error: row.error,
      createdAt: row.created_at,
      finishedAt: row.finished_at,
    }));
  }

  updateJobStatus(id: string, status: string, error?: string | null): void {
    const finishedAt =
      status === 'completed' || status === 'failed' || status === 'cancelled'
        ? new Date().toISOString()
        : null;
    this.db
      .prepare('UPDATE jobs SET status = ?, error = ?, finished_at = COALESCE(?, finished_at) WHERE id = ?')
      .run(status, error ?? null, finishedAt, id);
  }

  upsertJobStep(
    jobId: string,
    name: string,
    status: string,
    attempts: number,
    detail?: Record<string, unknown>,
  ): JobStepRecord {
    const now = new Date().toISOString();
    const detailJson = detail ? JSON.stringify(detail) : null;
    const existing = this.db
      .prepare('SELECT id, started_at FROM job_steps WHERE job_id = ? AND name = ?')
      .get(jobId, name) as { id: string; started_at: string | null } | undefined;

    if (existing) {
      const finishedAt =
        status === 'completed' || status === 'failed' || status === 'warn' || status === 'skipped' ? now : null;
      this.db
        .prepare(
          `UPDATE job_steps SET status = ?, attempts = ?, finished_at = ?, detail_json = COALESCE(?, detail_json)
           WHERE id = ?`,
        )
        .run(status, attempts, finishedAt, detailJson, existing.id);
      return {
        id: existing.id,
        jobId,
        name,
        status,
        attempts,
        startedAt: existing.started_at,
        finishedAt,
        detailJson,
      };
    }

    const id = crypto.randomUUID();
    const finishedAt =
      status === 'completed' || status === 'failed' || status === 'warn' || status === 'skipped' ? now : null;
    this.db
      .prepare(
        `INSERT INTO job_steps (id, job_id, name, status, attempts, started_at, finished_at, detail_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(id, jobId, name, status, attempts, now, finishedAt, detailJson);

    return {
      id,
      jobId,
      name,
      status,
      attempts,
      startedAt: now,
      finishedAt,
      detailJson,
    };
  }

  listJobSteps(jobId: string): JobStepRecord[] {
    const rows = this.db
      .prepare(
        `SELECT id, job_id, name, status, attempts, started_at, finished_at, detail_json
         FROM job_steps WHERE job_id = ? ORDER BY rowid ASC`,
      )
      .all(jobId) as Array<{
      id: string;
      job_id: string;
      name: string;
      status: string;
      attempts: number;
      started_at: string | null;
      finished_at: string | null;
      detail_json: string | null;
    }>;
    return rows.map((r) => ({
      id: r.id,
      jobId: r.job_id,
      name: r.name,
      status: r.status,
      attempts: r.attempts,
      startedAt: r.started_at,
      finishedAt: r.finished_at,
      detailJson: r.detail_json,
    }));
  }

  recordAgentRun(input: {
    jobId?: string;
    task: string;
    provider: string;
    model: string;
    latencyMs: number;
    ok: boolean;
    error?: string;
    promptChars: number;
    responseChars: number;
  }): void {
    this.db
      .prepare(
        `INSERT INTO agent_runs (id, job_id, task, provider, model, latency_ms, ok, error, prompt_chars, response_chars, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        crypto.randomUUID(),
        input.jobId ?? null,
        input.task,
        input.provider,
        input.model,
        Math.round(input.latencyMs),
        input.ok ? 1 : 0,
        input.error ?? null,
        input.promptChars,
        input.responseChars,
        new Date().toISOString(),
      );
  }

  saveQaReport(buildId: string, passed: boolean, report: QAReport): QaReportRecord {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO qa_reports (id, build_id, passed, report_json, created_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .run(id, buildId, passed ? 1 : 0, JSON.stringify(report), now);
    return { id, buildId, passed, report, createdAt: now };
  }

  getLatestQaByBuildId(buildId: string): QaReportRecord | null {
    const row = this.db
      .prepare(
        `SELECT id, build_id, passed, report_json, created_at
         FROM qa_reports WHERE build_id = ? ORDER BY created_at DESC LIMIT 1`,
      )
      .get(buildId) as
      | { id: string; build_id: string; passed: number; report_json: string; created_at: string }
      | undefined;
    if (!row) return null;
    return {
      id: row.id,
      buildId: row.build_id,
      passed: row.passed === 1,
      report: JSON.parse(row.report_json) as QAReport,
      createdAt: row.created_at,
    };
  }

  saveReview(input: {
    versionId: string;
    decision: string;
    notes: string | null;
    reviewer: string;
  }): ReviewRecord {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO reviews (id, version_id, decision, notes, reviewer, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(id, input.versionId, input.decision, input.notes, input.reviewer, now);
    return {
      id,
      versionId: input.versionId,
      decision: input.decision,
      notes: input.notes,
      reviewer: input.reviewer,
      createdAt: now,
    };
  }

  listReviewsByVersionId(versionId: string): ReviewRecord[] {
    const rows = this.db
      .prepare(
        `SELECT id, version_id, decision, notes, reviewer, created_at
         FROM reviews WHERE version_id = ? ORDER BY created_at DESC`,
      )
      .all(versionId) as Array<{
      id: string;
      version_id: string;
      decision: string;
      notes: string | null;
      reviewer: string;
      created_at: string;
    }>;
    return rows.map((r) => ({
      id: r.id,
      versionId: r.version_id,
      decision: r.decision,
      notes: r.notes,
      reviewer: r.reviewer,
      createdAt: r.created_at,
    }));
  }

  updateProject(projectId: string, patch: { name?: string; status?: string }): void {
    const now = new Date().toISOString();
    if (patch.name !== undefined && patch.status !== undefined) {
      this.db
        .prepare('UPDATE projects SET name = ?, status = ?, updated_at = ? WHERE id = ?')
        .run(patch.name, patch.status, now, projectId);
    } else if (patch.name !== undefined) {
      this.db
        .prepare('UPDATE projects SET name = ?, updated_at = ? WHERE id = ?')
        .run(patch.name, now, projectId);
    } else if (patch.status !== undefined) {
      this.db
        .prepare('UPDATE projects SET status = ?, updated_at = ? WHERE id = ?')
        .run(patch.status, now, projectId);
    }
  }

  saveExport(input: {
    versionId: string;
    target: string;
    path: string;
    status: string;
    notesJson?: string | null;
  }): ExportRecord {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO exports (id, version_id, target, path, status, notes_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(id, input.versionId, input.target, input.path, input.status, input.notesJson ?? null, now);
    return {
      id,
      versionId: input.versionId,
      target: input.target,
      path: input.path,
      status: input.status,
      notesJson: input.notesJson ?? null,
      createdAt: now,
    };
  }

  listExportsByVersionId(versionId: string): ExportRecord[] {
    const rows = this.db
      .prepare(
        `SELECT id, version_id, target, path, status, notes_json, created_at
         FROM exports WHERE version_id = ? ORDER BY created_at DESC`,
      )
      .all(versionId) as Array<{
      id: string;
      version_id: string;
      target: string;
      path: string;
      status: string;
      notes_json: string | null;
      created_at: string;
    }>;
    return rows.map((r) => ({
      id: r.id,
      versionId: r.version_id,
      target: r.target,
      path: r.path,
      status: r.status,
      notesJson: r.notes_json,
      createdAt: r.created_at,
    }));
  }

  getExportById(id: string): ExportRecord | null {
    const row = this.db
      .prepare(
        `SELECT id, version_id, target, path, status, notes_json, created_at
         FROM exports WHERE id = ?`,
      )
      .get(id) as
      | {
          id: string;
          version_id: string;
          target: string;
          path: string;
          status: string;
          notes_json: string | null;
          created_at: string;
        }
      | undefined;
    if (!row) return null;
    return {
      id: row.id,
      versionId: row.version_id,
      target: row.target,
      path: row.path,
      status: row.status,
      notesJson: row.notes_json,
      createdAt: row.created_at,
    };
  }

  insertEventsBatch(
    events: Array<{
      versionId: string;
      name: string;
      sessionId: string;
      platform: string;
      locale?: string;
      device?: string;
      ts: string;
      props?: Record<string, unknown>;
    }>,
  ): { accepted: number; ignored: number } {
    let accepted = 0;
    let ignored = 0;
    const findVersion = this.db.prepare('SELECT id, project_id FROM versions WHERE id = ?');
    const insert = this.db.prepare(
      `INSERT INTO events (id, project_id, version_id, name, session_id, platform, locale, device, ts, props_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );

    const tx = this.db.transaction(() => {
      for (const evt of events) {
        const v = findVersion.get(evt.versionId) as { id: string; project_id: string } | undefined;
        if (!v) {
          ignored += 1;
          continue;
        }
        insert.run(
          crypto.randomUUID(),
          v.project_id,
          v.id,
          evt.name,
          evt.sessionId,
          evt.platform,
          evt.locale ?? null,
          evt.device ?? null,
          evt.ts,
          evt.props ? JSON.stringify(evt.props) : null,
        );
        accepted += 1;
      }
    });
    tx();
    return { accepted, ignored };
  }

  getProjectStats(projectId: string, includePreview = false) {
    const rows = this.db
      .prepare(
        `SELECT name, session_id, platform, locale, device, ts, props_json
         FROM events WHERE project_id = ? ORDER BY ts ASC`,
      )
      .all(projectId) as Array<{
      name: string;
      session_id: string;
      platform: string;
      locale: string | null;
      device: string | null;
      ts: string;
      props_json: string | null;
    }>;

    const filtered = includePreview ? rows : rows.filter((r) => r.platform !== 'preview');
    const plays = filtered.filter((r) => r.name === 'game_started').length;
    const completions = filtered.filter((r) => r.name === 'game_finished').length;
    const replays = filtered.filter((r) => r.name === 'game_replayed').length;
    const pauses = filtered.filter((r) => r.name === 'game_paused').length;

    const completionRate = plays > 0 ? completions / plays : 0;
    const replayRate = plays > 0 ? replays / plays : 0;
    const pauseRate = plays > 0 ? pauses / plays : 0;

    let scoreSum = 0;
    let scoreCount = 0;
    const sessionTimes = new Map<string, { min: number; max: number }>();
    const byPlatform: Record<string, number> = {};
    const byLocale: Record<string, number> = {};
    const byDevice: Record<string, number> = {};
    const dailyMap = new Map<string, { plays: number; completions: number }>();

    for (const r of filtered) {
      const ms = Date.parse(r.ts);
      if (Number.isFinite(ms)) {
        const cur = sessionTimes.get(r.session_id) ?? { min: ms, max: ms };
        cur.min = Math.min(cur.min, ms);
        cur.max = Math.max(cur.max, ms);
        sessionTimes.set(r.session_id, cur);
      }

      if (r.name === 'game_started') {
        byPlatform[r.platform] = (byPlatform[r.platform] ?? 0) + 1;
        const loc = r.locale || 'unknown';
        byLocale[loc] = (byLocale[loc] ?? 0) + 1;
        const dev = r.device || 'unknown';
        byDevice[dev] = (byDevice[dev] ?? 0) + 1;
      }

      if (r.name === 'game_finished' && r.props_json) {
        try {
          const props = JSON.parse(r.props_json) as { score?: number };
          if (typeof props.score === 'number') {
            scoreSum += props.score;
            scoreCount += 1;
          }
        } catch {
          // ignore invalid props
        }
      }

      const day = r.ts.slice(0, 10);
      const dayEntry = dailyMap.get(day) ?? { plays: 0, completions: 0 };
      if (r.name === 'game_started') dayEntry.plays += 1;
      if (r.name === 'game_finished') dayEntry.completions += 1;
      dailyMap.set(day, dayEntry);
    }

    let durSum = 0;
    for (const s of sessionTimes.values()) {
      durSum += Math.max(0, (s.max - s.min) / 1000);
    }
    const averageSessionDurationSeconds =
      sessionTimes.size > 0 ? Math.round(durSum / sessionTimes.size) : 0;
    const averageScore = scoreCount > 0 ? Math.round(scoreSum / scoreCount) : 0;

    const insights: string[] = [];
    if (plays >= 3 && completionRate < 0.4) {
      insights.push('Players quit early: shorten the game or reduce time pressure.');
    }
    if (plays >= 3 && pauseRate > 0.3) {
      insights.push('High pause rate detected: check pacing or mobile ergonomics.');
    }
    if (plays >= 3 && replayRate >= 0.25) {
      insights.push('Strong replay rate: players are coming back for higher scores.');
    }
    if (plays === 0) {
      insights.push('No non-preview plays recorded yet. Share the game link to collect player data.');
    }

    const dailySeries = Array.from(dailyMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, counts]) => ({ date, ...counts }));

    const liveScore =
      plays === 0
        ? 0
        : Math.round(
            Math.min(1, completionRate) * 45 +
              Math.min(1, replayRate * 2) * 35 +
              Math.min(1, averageSessionDurationSeconds / 120) * 20,
          );
    const decision: 'scale' | 'improve' | 'stop' | 'insufficient_data' =
      plays < 5
        ? 'insufficient_data'
        : liveScore >= 70
          ? 'scale'
          : liveScore >= 40
            ? 'improve'
            : 'stop';

    return {
      plays,
      completions,
      completionRate,
      replayRate,
      pauseRate,
      averageSessionDurationSeconds,
      averageScore,
      liveScore,
      decision,
      byPlatform,
      byLocale,
      byDevice,
      dailySeries,
      insights,
    };
  }

  saveAssets(
    projectId: string,
    versionId: string,
    assets: Array<AssetManifestEntry & { sizeBytes?: number; metadata?: Record<string, unknown> }>,
  ): void {
    const projRow = this.db
      .prepare('SELECT owner_id FROM projects WHERE id = ?')
      .get(projectId) as { owner_id: string | null } | undefined;
    const ownerId = projRow?.owner_id ?? null;
    const stmt = this.db.prepare(
      `INSERT INTO assets (
         id, project_id, version_id, owner_id, name, asset_type, provider, model_id, model_version,
         source, licence, commercial_safe, prompt, path,
         sha256, storage_key, format, size_bytes, width, height, attribution, metadata_json, created_at
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    const now = new Date().toISOString();
    const tx = this.db.transaction(() => {
      for (const a of assets) {
        stmt.run(
          crypto.randomUUID(),
          projectId,
          versionId,
          ownerId,
          a.name,
          a.type,
          a.provider,
          a.modelId,
          a.modelVersion ?? null,
          a.source,
          a.licence,
          a.commercialSafe,
          a.prompt ?? null,
          a.path ?? null,
          a.sha256 ?? null,
          a.storageKey ?? null,
          a.format ?? null,
          a.sizeBytes ?? null,
          a.width ?? null,
          a.height ?? null,
          a.attribution ?? null,
          a.metadata ? JSON.stringify(a.metadata) : null,
          now,
        );
      }
    });
    tx();
  }

  findAssetBySha256(sha256: string): (AssetManifestEntry & { sizeBytes?: number }) | null {
    const r = this.db
      .prepare(
        `SELECT id, name, asset_type, provider, model_id, model_version, source, licence,
                commercial_safe, prompt, path, sha256, storage_key, format, size_bytes, width, height, attribution
         FROM assets WHERE sha256 = ? ORDER BY created_at DESC LIMIT 1`,
      )
      .get(sha256) as
      | {
          id: string;
          name: string;
          asset_type: AssetManifestEntry['type'];
          provider: string;
          model_id: string;
          model_version: string | null;
          source: string;
          licence: string;
          commercial_safe: 'yes' | 'restricted' | 'unknown';
          prompt: string | null;
          path: string | null;
          sha256: string | null;
          storage_key: string | null;
          format: AssetManifestEntry['format'] | null;
          size_bytes: number | null;
          width: number | null;
          height: number | null;
          attribution: string | null;
        }
      | undefined;
    if (!r) return null;
    return {
      id: r.id,
      name: r.name,
      type: r.asset_type,
      provider: r.provider,
      modelId: r.model_id,
      ...(r.model_version ? { modelVersion: r.model_version } : {}),
      source: r.source,
      licence: r.licence,
      commercialSafe: r.commercial_safe,
      ...(r.prompt ? { prompt: r.prompt } : {}),
      ...(r.path ? { path: r.path } : {}),
      ...(r.sha256 ? { sha256: r.sha256 } : {}),
      ...(r.storage_key ? { storageKey: r.storage_key } : {}),
      ...(r.format ? { format: r.format } : {}),
      ...(r.size_bytes !== null ? { sizeBytes: r.size_bytes } : {}),
      ...(r.width !== null ? { width: r.width } : {}),
      ...(r.height !== null ? { height: r.height } : {}),
      ...(r.attribution ? { attribution: r.attribution } : {}),
    };
  }

  listAssetsByProject(projectId: string): AssetManifestEntry[] {
    const rows = this.db
      .prepare(
        `SELECT id, name, asset_type, provider, model_id, model_version, source, licence,
                commercial_safe, prompt, path, sha256, storage_key, format, width, height, attribution
         FROM assets WHERE project_id = ? ORDER BY created_at DESC`,
      )
      .all(projectId) as Array<{
      id: string;
      name: string;
      asset_type: AssetManifestEntry['type'];
      provider: string;
      model_id: string;
      model_version: string | null;
      source: string;
      licence: string;
      commercial_safe: 'yes' | 'restricted' | 'unknown';
      prompt: string | null;
      path: string | null;
      sha256: string | null;
      storage_key: string | null;
      format: AssetManifestEntry['format'] | null;
      width: number | null;
      height: number | null;
      attribution: string | null;
    }>;
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      type: r.asset_type,
      provider: r.provider,
      modelId: r.model_id,
      ...(r.model_version ? { modelVersion: r.model_version } : {}),
      source: r.source,
      licence: r.licence,
      commercialSafe: r.commercial_safe,
      ...(r.prompt ? { prompt: r.prompt } : {}),
      ...(r.path ? { path: r.path } : {}),
      ...(r.sha256 ? { sha256: r.sha256 } : {}),
      ...(r.storage_key ? { storageKey: r.storage_key } : {}),
      ...(r.format ? { format: r.format } : {}),
      ...(r.width !== null ? { width: r.width } : {}),
      ...(r.height !== null ? { height: r.height } : {}),
      ...(r.attribution ? { attribution: r.attribution } : {}),
    }));
  }
}

