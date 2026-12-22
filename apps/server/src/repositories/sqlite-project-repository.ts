import crypto from 'node:crypto';
import type { SqliteDb } from '../db/connection.js';
import type { CreateProjectInput, Project, ProjectRepository } from './types.js';

interface ProjectRow {
  id: string;
  name: string;
  prompt: string;
  status: string;
  created_by: string;
  owner_id: string | null;
  created_at: string;
  updated_at: string;
}

function mapProject(row: ProjectRow): Project {
  return {
    id: row.id,
    name: row.name,
    prompt: row.prompt,
    status: row.status,
    createdBy: row.created_by,
    ownerId: row.owner_id ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class SqliteProjectRepository implements ProjectRepository {
  constructor(private readonly db: SqliteDb) {}

  create(input: CreateProjectInput): Project {
    const id = input.id ?? crypto.randomUUID();
    const now = new Date().toISOString();
    const status = input.status ?? 'draft';
    const createdBy = input.createdBy ?? 'local';
    const ownerId = input.ownerId ?? null;

    this.db
      .prepare(
        `INSERT INTO projects (id, name, prompt, status, created_by, owner_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(id, input.name, input.prompt, status, createdBy, ownerId, now, now);

    return {
      id,
      name: input.name,
      prompt: input.prompt,
      status,
      createdBy,
      ownerId,
      createdAt: now,
      updatedAt: now,
    };
  }

  getById(id: string): Project | null {
    const row = this.db
      .prepare(
        `SELECT id, name, prompt, status, created_by, owner_id, created_at, updated_at
         FROM projects WHERE id = ?`,
      )
      .get(id) as ProjectRow | undefined;

    return row ? mapProject(row) : null;
  }

  list(): Project[] {
    const rows = this.db
      .prepare(
        `SELECT id, name, prompt, status, created_by, owner_id, created_at, updated_at
         FROM projects ORDER BY created_at DESC`,
      )
      .all() as ProjectRow[];

    return rows.map(mapProject);
  }

  listByOwner(ownerId: string): Project[] {
    const rows = this.db
      .prepare(
        `SELECT id, name, prompt, status, created_by, owner_id, created_at, updated_at
         FROM projects WHERE owner_id = ? ORDER BY created_at DESC`,
      )
      .all(ownerId) as ProjectRow[];

    return rows.map(mapProject);
  }
}

