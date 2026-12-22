export interface HealthResponse {
  status: string;
  version: string;
  uptimeSeconds: number;
  db: string;
}

export interface TemplateSummary {
  id: string;
  name: string;
  description: string;
  mechanic: string;
  locales: string[];
}

export interface ProjectItem {
  id: string;
  name: string;
  prompt: string;
  status: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface VersionItem {
  id: string;
  projectId: string;
  number: number;
  specJson: string;
  parentVersionId: string | null;
  source: string;
  listingJson: string | null;
  createdAt: string;
}

export interface QAGateItem {
  id: string;
  name: string;
  status: string;
  durationMs: number;
  details: string;
}

export interface QAReportRecord {
  id: string;
  buildId: string;
  passed: boolean;
  report: {
    passed: boolean;
    qualityScore?: number;
    technicalScore?: number;
    visualScore?: number;
    gameplayScore?: number;
    progressionScore?: number;
    platformReadinessScore?: number;
    rubric24of30?: {
      total: number;
      max: number;
      minDimension: number;
      passed24of30: boolean;
    };
    publishReadiness?: string;
    repairHints?: string[];
    screenshots?: string[];
    gates: QAGateItem[];
    metrics: { loadMs: number | null; fps: number | null; sizeBytes: number };
  };
  createdAt: string;
}

export interface ReviewItem {
  id: string;
  versionId: string;
  decision: string;
  notes: string | null;
  reviewer: string;
  createdAt: string;
}

export interface JobItem {
  id: string;
  projectId: string;
  kind: string;
  status: string;
  error: string | null;
  createdAt: string;
  finishedAt: string | null;
}

export interface JobStepItem {
  id: string;
  jobId: string;
  name: string;
  status: string;
  attempts: number;
  startedAt: string | null;
  finishedAt: string | null;
  detailJson: string | null;
}

export interface ProjectDetailResponse {
  project: ProjectItem;
  versions: VersionItem[];
  latestVersion: VersionItem | null;
  latestBuild: { id: string; hash: string; sizeBytes: number } | null;
  latestQa: QAReportRecord | null;
  reviews: ReviewItem[];
  jobs: JobItem[];
  latestJobSteps: JobStepItem[];
  playUrl: string | null;
}

export interface DoctorResponse {
  provider: string;
  providerLabel: string;
  endpoint: string;
  mainUrl?: string;
  reviewUrl?: string;
  hasMainKey?: boolean;
  hasReviewKey?: boolean;
  overrideActive?: boolean;
  mainModel: string;
  reviewModel: string;
  reviewerIndependent: boolean;
  llmReachable: boolean;
  availableModels: string[];
  llmError: string | null;
  checkedAt: string;
  playwrightInstalled: boolean;
  qaBrowser: string;
  imageProvider?: {
    provider: string;
    configured: boolean;
    reachable: boolean;
    model: string;
    endpoint: string;
    hardwareNote: string;
    fallbackActive: boolean;
    error?: string;
  };
  gameFactory3A?: {
    ok: boolean;
    pythonVersion: string;
    vendorPresent: boolean;
    codeAssetReady: boolean;
    capabilities: Array<{
      id: string;
      name: string;
      status: string;
      provider: string;
      hardwareNote: string;
    }>;
    error?: string;
  };
}

export interface LlmTestPayload {
  provider: 'openai' | 'mock';
  baseUrl?: string;
  model: string;
  apiKey?: string;
  useSavedKey?: boolean;
}

export interface LlmTestResponse {
  reachable: boolean;
  availableModels: string[];
  error: string | null;
  latencyMs: number;
}

export interface LlmUpdatePayload {
  provider: 'openai' | 'mock';
  baseUrl?: string;
  model: string;
  apiKey?: string;
  keepExistingKey?: boolean;
  review?: {
    enabled: boolean;
    baseUrl?: string;
    model?: string;
    apiKey?: string;
    keepExistingKey?: boolean;
  };
}

export function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL;
  if (typeof configured === 'string' && configured.trim().length > 0) {
    return configured.replace(/\/+$/, '');
  }
  return 'http://localhost:8787';
}

export function getUserName(): string {
  try {
    return globalThis.localStorage?.getItem('gf_user_name') || 'local';
  } catch {
    return 'local';
  }
}

export function setUserName(name: string): void {
  try {
    globalThis.localStorage?.setItem('gf_user_name', name.trim() || 'local');
  } catch {
    // ignore storage errors
  }
}

let inMemoryCsrfToken: string | null = null;

export function setCsrfToken(token: string | null): void {
  inMemoryCsrfToken = token;
}

export function getCsrfToken(): string | null {
  if (inMemoryCsrfToken) return inMemoryCsrfToken;
  if (typeof document !== 'undefined' && document.cookie) {
    for (const part of document.cookie.split(';')) {
      const idx = part.indexOf('=');
      if (idx === -1) continue;
      if (part.slice(0, idx).trim() === 'gf_csrf') {
        return decodeURIComponent(part.slice(idx + 1).trim());
      }
    }
  }
  return null;
}

export interface AuthUser {
  id: string;
  username: string;
  email: string;
  displayName: string;
  role: 'admin' | 'user';
  isActive: boolean;
  mustChangePassword: boolean;
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string | null;
  projectCount?: number;
  loginCount?: number;
}

export interface LoginActivityRecord {
  id: string;
  userId: string | null;
  identifier: string;
  eventType: 'login_success' | 'login_failed';
  ipAddress: string | null;
  userAgent: string | null;
  failureReason: string | null;
  createdAt: string;
}

export interface AuthStatusResponse {
  authenticated: boolean;
  needsSetup: boolean;
  hasExistingProjects: boolean;
  user: AuthUser | null;
  csrfToken?: string;
}

async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  headers.set('Accept', 'application/json');
  const method = (init?.method ?? 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    const csrf = getCsrfToken();
    if (csrf) {
      headers.set('X-CSRF-Token', csrf);
    }
  }
  if (init?.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${getApiBaseUrl()}${path}`, {
    ...init,
    credentials: 'include',
    headers,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errMsg =
      (body as { error?: { message?: string } })?.error?.message ??
      `Request failed with HTTP ${res.status}`;
    throw new Error(errMsg);
  }
  return body as T;
}

export async function fetchAuthStatus(): Promise<AuthStatusResponse> {
  const res = await apiRequest<AuthStatusResponse>('/api/auth/status');
  if (res.csrfToken) setCsrfToken(res.csrfToken);
  return res;
}

export async function setupInitialAdmin(input: {
  username: string;
  email: string;
  displayName?: string;
  password: string;
}): Promise<{ user: AuthUser; csrfToken: string; migratedProjects: number }> {
  const res = await apiRequest<{ user: AuthUser; csrfToken: string; migratedProjects: number }>(
    '/api/auth/setup',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );
  setCsrfToken(res.csrfToken);
  return res;
}

export async function registerAccount(input: {
  displayName: string;
  username: string;
  email: string;
  password: string;
}): Promise<{ user: AuthUser; message: string }> {
  return apiRequest<{ user: AuthUser; message: string }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function loginUser(
  identifier: string,
  password: string,
): Promise<{ user: AuthUser; csrfToken: string }> {
  const res = await apiRequest<{ user: AuthUser; csrfToken: string }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ identifier, password }),
  });
  setCsrfToken(res.csrfToken);
  return res;
}

export async function logoutUser(): Promise<void> {
  try {
    await apiRequest<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
  } finally {
    setCsrfToken(null);
  }
}

export async function updateOwnProfile(patch: {
  displayName?: string;
  email?: string;
}): Promise<{ user: AuthUser }> {
  return apiRequest<{ user: AuthUser }>('/api/auth/profile', {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export async function changeOwnPassword(
  currentPassword: string,
  newPassword: string,
): Promise<{ ok: boolean }> {
  return apiRequest<{ ok: boolean }>('/api/auth/change-password', {
    method: 'POST',
    body: JSON.stringify({ currentPassword, newPassword }),
  });
}

export async function fetchAdminUsers(params?: {
  q?: string;
  role?: 'admin' | 'user' | '';
  status?: 'active' | 'inactive' | '';
}): Promise<{ users: AuthUser[] }> {
  const sp = new URLSearchParams();
  if (params?.q?.trim()) sp.set('q', params.q.trim());
  if (params?.role) sp.set('role', params.role);
  if (params?.status) sp.set('status', params.status);
  const qs = sp.toString();
  return apiRequest<{ users: AuthUser[] }>(`/api/admin/users${qs ? `?${qs}` : ''}`);
}

export async function fetchAdminUserActivity(
  id: string,
): Promise<{ user: AuthUser; activity: LoginActivityRecord[] }> {
  return apiRequest<{ user: AuthUser; activity: LoginActivityRecord[] }>(
    `/api/admin/users/${encodeURIComponent(id)}/activity`,
  );
}

export async function createAdminUser(input: {
  username: string;
  email: string;
  displayName: string;
  password: string;
  role: 'admin' | 'user';
  isActive?: boolean;
}): Promise<{ user: AuthUser }> {
  return apiRequest<{ user: AuthUser }>('/api/admin/users', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function updateAdminUser(
  id: string,
  patch: {
    username?: string;
    email?: string;
    displayName?: string;
    role?: 'admin' | 'user';
    isActive?: boolean;
  },
): Promise<{ user: AuthUser }> {
  return apiRequest<{ user: AuthUser }>(`/api/admin/users/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export async function resetAdminUserPassword(
  id: string,
  newPassword: string,
): Promise<{ ok: boolean }> {
  return apiRequest<{ ok: boolean }>(
    `/api/admin/users/${encodeURIComponent(id)}/reset-password`,
    {
      method: 'POST',
      body: JSON.stringify({ newPassword }),
    },
  );
}

export async function deleteAdminUser(id: string, reassign = false): Promise<{ ok: boolean }> {
  return apiRequest<{ ok: boolean }>(
    `/api/admin/users/${encodeURIComponent(id)}${reassign ? '?reassign=true' : ''}`,
    {
      method: 'DELETE',
    },
  );
}

export async function fetchHealth(): Promise<HealthResponse> {
  return apiRequest<HealthResponse>('/api/health');
}

export async function fetchTemplates(): Promise<{ templates: TemplateSummary[] }> {
  return apiRequest<{ templates: TemplateSummary[] }>('/api/templates');
}

export async function fetchProjects(
  limit = 50,
  offset = 0,
): Promise<{ items: ProjectItem[]; total: number; limit: number; offset: number }> {
  return apiRequest<{ items: ProjectItem[]; total: number; limit: number; offset: number }>(
    `/api/projects?limit=${limit}&offset=${offset}`,
  );
}

export async function fetchProjectVersion(
  id: string,
  versionNumber: number,
): Promise<{
  version: VersionItem;
  build: { id: string; hash: string; sizeBytes: number } | null;
  qa: QAReportRecord | null;
  reviews: ReviewItem[];
  playUrl: string;
}> {
  return apiRequest(`/api/projects/${encodeURIComponent(id)}/versions/${versionNumber}`);
}

export async function fetchProjectDetail(id: string): Promise<ProjectDetailResponse> {
  return apiRequest<ProjectDetailResponse>(`/api/projects/${encodeURIComponent(id)}`);
}

export async function createProject(payload: {
  prompt?: string;
  templateId?: string;
  options?: {
    title?: string;
    mechanic?: string;
    gameType?: 'auto' | '2d' | '3d-prototype';
    artStyle?: string;
    difficulty?: 'easy' | 'medium' | 'hard';
    locales?: string[];
    audioEnabled?: boolean;
    animationEnabled?: boolean;
    visualPolishEnabled?: boolean;
  };
}): Promise<{ project: ProjectItem; jobId: string }> {
  return apiRequest<{ project: ProjectItem; jobId: string }>('/api/projects', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function reviseProject(
  projectId: string,
  instruction: string,
  fromVersion?: number,
): Promise<{ jobId: string }> {
  return apiRequest<{ jobId: string }>(`/api/projects/${encodeURIComponent(projectId)}/revise`, {
    method: 'POST',
    body: JSON.stringify({ instruction, fromVersion }),
  });
}

export async function patchVersionSpec(
  projectId: string,
  versionNumber: number,
  spec: unknown,
): Promise<{ version: VersionItem; playUrl: string }> {
  return apiRequest<{ version: VersionItem; playUrl: string }>(
    `/api/projects/${encodeURIComponent(projectId)}/versions/${versionNumber}/spec`,
    {
      method: 'PATCH',
      body: JSON.stringify({ spec }),
    },
  );
}

export async function submitReview(
  projectId: string,
  versionNumber: number,
  payload: { decision: 'approve' | 'changes_requested'; notes: string; reviewer: string },
): Promise<{ review: ReviewItem; project: ProjectItem }> {
  return apiRequest<{ review: ReviewItem; project: ProjectItem }>(
    `/api/projects/${encodeURIComponent(projectId)}/versions/${versionNumber}/review`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export async function fetchJob(jobId: string): Promise<{ job: JobItem; steps: JobStepItem[] }> {
  return apiRequest<{ job: JobItem; steps: JobStepItem[] }>(`/api/jobs/${encodeURIComponent(jobId)}`);
}

export async function retryJob(jobId: string): Promise<{ jobId: string }> {
  return apiRequest<{ jobId: string }>(`/api/jobs/${encodeURIComponent(jobId)}/retry`, {
    method: 'POST',
  });
}

export async function cancelJob(jobId: string): Promise<{ ok: boolean; job: JobItem }> {
  return apiRequest<{ ok: boolean; job: JobItem }>(`/api/jobs/${encodeURIComponent(jobId)}/cancel`, {
    method: 'POST',
  });
}

export async function rebuildVersion(
  projectId: string,
  versionNumber: number,
): Promise<{ playUrl: string }> {
  return apiRequest<{ playUrl: string }>(
    `/api/projects/${encodeURIComponent(projectId)}/versions/${versionNumber}/rebuild`,
    { method: 'POST' },
  );
}

export async function fetchDoctor(): Promise<DoctorResponse> {
  return apiRequest<DoctorResponse>('/api/doctor');
}

export async function testLlmConnection(payload: LlmTestPayload): Promise<LlmTestResponse> {
  return apiRequest<LlmTestResponse>('/api/settings/llm/test', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function saveLlmSettings(payload: LlmUpdatePayload): Promise<DoctorResponse> {
  return apiRequest<DoctorResponse>('/api/settings/llm', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function resetLlmSettings(): Promise<DoctorResponse> {
  return apiRequest<DoctorResponse>('/api/settings/llm', {
    method: 'DELETE',
  });
}

export interface ExportTargetInfo {
  id: string;
  name: string;
  status: string;
  description: string;
  deploySteps: string[];
}

export interface ExportItem {
  id: string;
  versionId: string;
  target: string;
  path: string;
  status: string;
  notesJson: string | null;
  createdAt: string;
}

export async function fetchExportTargets(): Promise<{ targets: ExportTargetInfo[] }> {
  return apiRequest<{ targets: ExportTargetInfo[] }>('/api/export-targets');
}

export async function fetchVersionExports(
  projectId: string,
  versionNumber: number,
): Promise<{ exports: ExportItem[] }> {
  return apiRequest<{ exports: ExportItem[] }>(
    `/api/projects/${encodeURIComponent(projectId)}/versions/${versionNumber}/exports`,
  );
}

export async function createVersionExports(
  projectId: string,
  versionNumber: number,
  payload: { targets: string[]; rightsReviewed: boolean; overrideReason?: string },
): Promise<{ exports: ExportItem[]; rightsNotes: Array<{ code: string; severity: string; message: string }> }> {
  return apiRequest<{
    exports: ExportItem[];
    rightsNotes: Array<{ code: string; severity: string; message: string }>;
  }>(`/api/projects/${encodeURIComponent(projectId)}/versions/${versionNumber}/exports`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export interface ProjectStatsResponse {
  plays: number;
  completions: number;
  completionRate: number;
  replayRate: number;
  pauseRate: number;
  averageSessionDurationSeconds: number;
  averageScore: number;
  byPlatform: Record<string, number>;
  byLocale: Record<string, number>;
  byDevice: Record<string, number>;
  dailySeries: Array<{ date: string; plays: number; completions: number }>;
  insights: string[];
}

export async function fetchProjectStats(
  projectId: string,
  includePreview = false,
): Promise<ProjectStatsResponse> {
  const qs = includePreview ? '?includePreview=true' : '';
  return apiRequest<ProjectStatsResponse>(
    `/api/projects/${encodeURIComponent(projectId)}/stats${qs}`,
  );
}

export interface PublishReadinessCheck {
  name: string;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
}

export interface PublishReadinessResponse {
  ready: boolean;
  checks: PublishReadinessCheck[];
}

export async function fetchProjectReadiness(projectId: string): Promise<PublishReadinessResponse> {
  return apiRequest<PublishReadinessResponse>(
    `/api/projects/${encodeURIComponent(projectId)}/readiness`,
  );
}

export interface AssetRecord {
  id: string;
  name: string;
  type: string;
  provider: string;
  modelId: string;
  source: string;
  licence: string;
  commercialSafe: string;
}

export async function fetchProjectAssets(projectId: string): Promise<{ assets: AssetRecord[] }> {
  return apiRequest<{ assets: AssetRecord[] }>(
    `/api/projects/${encodeURIComponent(projectId)}/assets`,
  );
}
