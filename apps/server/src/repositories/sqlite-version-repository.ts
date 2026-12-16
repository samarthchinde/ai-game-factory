import crypto from 'node:crypto';
import type { SqliteDb } from '../db/connection.js';
import { ImmutableVersionError } from '../errors.js';
import type {
  CreateVersionInput,
  Version,
  VersionRepository,
  VersionSource,
} from './types.js';

interface VersionRow {
  id: string;
  project_id: string;
  number: number;
  spec_json: string;
  parent_version_id: string | null;
  source: VersionSource;
  listing_json: string | null;
  created_at: string;
}

function mapVersion(row: VersionRow): Version {
  return {
    id: row.id,
    projectId: row.project_id,
    number: row.number,
    specJson: row.spec_json,
    parentVersionId: row.parent_version_id,
    source: row.source,
    listingJson: row.listing_json,
    createdAt: row.created_at,
  };
}

export class SqliteVersionRepository implements VersionRepository {
  constructor(private readonly db: SqliteDb) {}

  create(input: CreateVersionInput): Version {
    const id = input.id ?? crypto.randomUUID();
    const now = new Date().toISOString();
    const parentVersionId = input.parentVersionId ?? null;
    const listingJson = input.listingJson ?? null;

    const insertTx = this.db.transaction(() => {
      const nextNumber = this.getNextVersionNumber(input.projectId);
      this.db
        .prepare(
          `INSERT INTO versions (
             id, project_id, number, spec_json, parent_version_id, source, listing_json, created_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          id,
          input.projectId,
          nextNumber,
          input.specJson,
          parentVersionId,
          input.source,
          listingJson,
          now,
        );

      return {
        id,
        projectId: input.projectId,
        number: nextNumber,
        specJson: input.specJson,
        parentVersionId,
        source: input.source,
        listingJson,
        createdAt: now,
      };
    });

    return insertTx();
  }

  getById(id: string): Version | null {
    const row = this.db
      .prepare(
        `SELECT id, project_id, number, spec_json, parent_version_id, source, listing_json, created_at
         FROM versions WHERE id = ?`,
      )
      .get(id) as VersionRow | undefined;

    return row ? mapVersion(row) : null;
  }

  getByProjectAndNumber(projectId: string, number: number): Version | null {
    const row = this.db
      .prepare(
        `SELECT id, project_id, number, spec_json, parent_version_id, source, listing_json, created_at
         FROM versions WHERE project_id = ? AND number = ?`,
      )
      .get(projectId, number) as VersionRow | undefined;

    return row ? mapVersion(row) : null;
  }

  listByProject(projectId: string): Version[] {
    const rows = this.db
      .prepare(
        `SELECT id, project_id, number, spec_json, parent_version_id, source, listing_json, created_at
         FROM versions WHERE project_id = ? ORDER BY number ASC`,
      )
      .all(projectId) as VersionRow[];

    return rows.map(mapVersion);
  }

  getNextVersionNumber(projectId: string): number {
    const row = this.db
      .prepare('SELECT COALESCE(MAX(number), 0) AS max_num FROM versions WHERE project_id = ?')
      .get(projectId) as { max_num: number } | undefined;

    return (row?.max_num ?? 0) + 1;
  }

  update(id: string): never {
    throw new ImmutableVersionError(id);
  }
}

