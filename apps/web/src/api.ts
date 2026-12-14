export interface HealthResponse {
  status: string;
  version: string;
  uptimeSeconds: number;
  db: string;
}

export function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL;
  if (typeof configured === 'string' && configured.trim().length > 0) {
    return configured.replace(/\/+$/, '');
  }
  return 'http://localhost:8787';
}

export async function fetchHealth(baseUrl: string = getApiBaseUrl()): Promise<HealthResponse> {
  const res = await fetch(`${baseUrl}/api/health`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`Health check failed with status ${res.status}`);
  }
  return (await res.json()) as HealthResponse;
}

