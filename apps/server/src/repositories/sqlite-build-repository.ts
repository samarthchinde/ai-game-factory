import crypto from 'node:crypto';
import type { SqliteDb } from '../db/connection.js';
import type { Build, BuildRepository, CreateBuildInput } from './types.js';

interface BuildRow {
  id: string;
  version_id: string;
  path: string;
  hash: string;
  size_bytes: number;
  status: string;
  created_at: string;
}

function mapBuild(row: BuildRow): Build {
  return {
    id: row.id,
    versionId: row.version_id,
    path: row.path,
    hash: row.hash,
    sizeBytes: row.size_bytes,
    status: row.status,
    createdAt: row.created_at,
  };
}

export class SqliteBuildRepository implements BuildRepository {
  constructor(private readonly db: SqliteDb) {}

  create(input: CreateBuildInput): Build {
    const id = input.id ?? crypto.randomUUID();
    const now = new Date().toISOString();

    this.db
      .prepare(
        `INSERT INTO builds (id, version_id, path, hash, size_bytes, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(id, input.versionId, input.path, input.hash, input.sizeBytes, input.status, now);

    return {
      id,
      versionId: input.versionId,
      path: input.path,
      hash: input.hash,
      sizeBytes: input.sizeBytes,
      status: input.status,
      createdAt: now,
    };
  }

  getLatestByVersionId(versionId: string): Build | null {
    const row = this.db
      .prepare(
        `SELECT id, version_id, path, hash, size_bytes, status, created_at
         FROM builds WHERE version_id = ? ORDER BY created_at DESC LIMIT 1`,
      )
      .get(versionId) as BuildRow | undefined;

    return row ? mapBuild(row) : null;
  }

  listByVersionId(versionId: string): Build[] {
    const rows = this.db
      .prepare(
        `SELECT id, version_id, path, hash, size_bytes, status, created_at
         FROM builds WHERE version_id = ? ORDER BY created_at DESC`,
      )
      .all(versionId) as BuildRow[];

    return rows.map(mapBuild);
  }
}

