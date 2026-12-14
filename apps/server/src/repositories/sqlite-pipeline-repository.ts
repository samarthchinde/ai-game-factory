import crypto from 'node:crypto';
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
    this.db
      .prepare(
        `INSERT INTO jobs (id, project_id, kind, status, error, created_at, finished_at)
         VALUES (?, ?, ?, 'queued', NULL, ?, NULL)`,
      )
      .run(id, projectId, kind, now);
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
        status === 'completed' || status === 'failed' || status === 'warn' ? now : null;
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
      status === 'completed' || status === 'failed' || status === 'warn' ? now : null;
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
}

