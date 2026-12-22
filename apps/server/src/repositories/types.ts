export interface Project {
  id: string;
  name: string;
  prompt: string;
  status: string;
  createdBy: string;
  ownerId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateProjectInput {
  id?: string;
  name: string;
  prompt: string;
  status?: string;
  createdBy?: string;
  ownerId?: string | null;
}

export interface ProjectRepository {
  create(input: CreateProjectInput): Project;
  getById(id: string): Project | null;
  list(): Project[];
  listByOwner(ownerId: string): Project[];
}

export type VersionSource = 'agent' | 'human' | 'template';

export interface Version {
  id: string;
  projectId: string;
  number: number;
  specJson: string;
  parentVersionId: string | null;
  source: VersionSource;
  listingJson: string | null;
  createdAt: string;
}

export interface CreateVersionInput {
  id?: string;
  projectId: string;
  specJson: string;
  parentVersionId?: string | null;
  source: VersionSource;
  listingJson?: string | null;
}

export interface VersionRepository {
  create(input: CreateVersionInput): Version;
  getById(id: string): Version | null;
  getByProjectAndNumber(projectId: string, number: number): Version | null;
  listByProject(projectId: string): Version[];
  getNextVersionNumber(projectId: string): number;
  update(id: string, patch: Partial<Pick<Version, 'specJson' | 'listingJson'>>): never;
}

export interface Build {
  id: string;
  versionId: string;
  path: string;
  hash: string;
  sizeBytes: number;
  status: string;
  createdAt: string;
}

export interface CreateBuildInput {
  id?: string;
  versionId: string;
  path: string;
  hash: string;
  sizeBytes: number;
  status: string;
}

export interface BuildRepository {
  create(input: CreateBuildInput): Build;
  getLatestByVersionId(versionId: string): Build | null;
  listByVersionId(versionId: string): Build[];
}

