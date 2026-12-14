export interface Project {
  id: string;
  name: string;
  prompt: string;
  status: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateProjectInput {
  id?: string;
  name: string;
  prompt: string;
  status?: string;
  createdBy?: string;
}

export interface ProjectRepository {
  create(input: CreateProjectInput): Project;
  getById(id: string): Project | null;
  list(): Project[];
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
  listByProject(projectId: string): Version[];
  getNextVersionNumber(projectId: string): number;
  update(id: string, patch: Partial<Pick<Version, 'specJson' | 'listingJson'>>): never;
}

