import type {
  Scan, DashboardData, ConnectionsResponse, HealthResponse, Finding, Stats, RepoItem, RepoCheck,
  Credential, RunnerResponse,
} from './types';

async function get<T>(path: string): Promise<T> {
  const res = await fetch(path, { cache: 'no-store' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as any).error || `HTTP ${res.status}`);
  return data as T;
}

async function send<T>(path: string, method: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as any).error || `HTTP ${res.status}`);
  return data as T;
}

export const api = {
  health: () => get<HealthResponse>('/api/health'),
  dashboard: () => get<DashboardData>('/api/dashboard'),

  scans: (limit = 50) => get<{ scans: Scan[]; total: number }>(`/api/scans?limit=${limit}`),
  scan: (id: string) => get<{ scan: Scan }>(`/api/scans/${id}`),
  createScan: (body: {
    repoUrl: string;
    ref?: string | null;
    mode?: string;
    dockerfile?: string | null;
    token?: string;
  }) => send<{ scan: Scan }>('/api/scans', 'POST', body),
  cancelScan: (id: string) => send<{ ok: boolean }>(`/api/scans/${id}/cancel`, 'POST'),
  deleteScan: (id: string) => send<{ ok: boolean }>(`/api/scans/${id}`, 'DELETE'),

  findings: (id: string, q: { severity?: string | null; category?: string | null; limit?: number; offset?: number } = {}) => {
    const p = new URLSearchParams();
    p.set('limit', String(q.limit ?? 100));
    p.set('offset', String(q.offset ?? 0));
    if (q.severity) p.set('severity', q.severity);
    if (q.category) p.set('category', q.category);
    return get<{ findings: Finding[]; total: number; stats: Stats | null }>(`/api/scans/${id}/findings?${p}`);
  },
  events: (id: string) => get<{ events: { id: number; ts: string; level: string; stage: string | null; message: string }[] }>(`/api/scans/${id}/events`),

  repos: (q = '') => get<{ repos: RepoItem[]; accounts: { provider: string }[]; reason?: string }>(
    `/api/repos${q ? `?q=${encodeURIComponent(q)}` : ''}`,
  ),
  checkRepo: (body: { repoUrl: string; token?: string }) =>
    send<RepoCheck>('/api/repos/check', 'POST', body),

  credentials: () => get<{ credentials: Credential[] }>('/api/credentials'),
  createCredential: (body: Record<string, unknown>) =>
    send<{ credential: Credential }>('/api/credentials', 'POST', body),
  updateCredential: (id: string, body: Record<string, unknown>) =>
    send<{ credential: Credential }>(`/api/credentials/${id}`, 'PATCH', body),
  deleteCredential: (id: string) => send<{ ok: boolean }>(`/api/credentials/${id}`, 'DELETE'),

  runner: () => get<RunnerResponse>('/api/runner'),
  saveRunner: (body: Record<string, unknown>) =>
    send<RunnerResponse>('/api/runner', 'PUT', body),

  connections: () => get<ConnectionsResponse>('/api/connections'),
  disconnect: (provider: string) => send<{ ok: boolean }>(`/api/connections?provider=${provider}`, 'DELETE'),
  logout: () => send<{ ok: boolean }>('/api/logout', 'POST'),
};
