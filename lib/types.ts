import type { RepoDetails } from './repo-details';
export type Severity = 'critical' | 'high' | 'medium' | 'low' | 'unknown';

export type Finding = {
  id: string;
  category: 'secret' | 'sast' | 'dependency' | 'misconfig' | 'image';
  severity: Severity;
  title: string;
  description: string | null;
  file: string | null;
  line: number | null;
  resource: string | null;
  rule_id: string | null;
  cve: string | null;
  package_name: string | null;
  installed_version: string | null;
  fixed_version: string | null;
  url: string | null;
};

export type Stats = {
  total: number;
  bySeverity: Record<Severity, number>;
  byCategory: Record<string, number>;
  score: number;
  grade: string;
  /** Extra metadata recorded at checkout time. */
  dockerfiles?: { path: string; depth: number }[];
  repo?: RepoDetails | null;
};

export type Stage = {
  scan_id: string;
  key: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'skipped';
  detail: string | null;
  duration_ms: number | null;
};

export type Scan = {
  id: string;
  repo_url: string;
  provider: 'github' | 'gitlab';
  owner: string;
  name: string;
  ref: string | null;
  options: { mode: 'quick' | 'standard' | 'full'; dockerfile?: string | null };
  status: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
  stage: string | null;
  progress: number;
  error: string | null;
  commit_sha: string | null;
  image_tag: string | null;
  stats: Stats | null;
  score: number | null;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
  stages?: Stage[];
};

export type Connection = {
  provider: 'github' | 'gitlab';
  host: string;
  remoteUser: string;
  displayName: string;
  avatarUrl: string | null;
  scope: string | null;
  expiresAt: string | null;
};

export type ConnectionsResponse = {
  connections: Connection[];
  available: { id: 'github' | 'gitlab'; label: string; host: string }[];
  serverTokens: { github: boolean; gitlab: boolean };
};

export type DashboardData = {
  totals: { scans: number; completed: number; failed: number; active: number };
  bySeverity: Record<Severity, number>;
  byCategory: Record<string, number>;
  avgScore: number | null;
  recent: { id: string; name: string; owner: string; provider: string; status: string; score: number | null; created_at: string; finished_at: string | null; stats: Stats | null }[];
  trend: { id: string; name: string; score: number; finished_at: string }[];
};

export type RunnerSettings = {
  dockerHost: string
  dockerBin: string
  maxConcurrentScans: number
}

export type RunnerResponse = {
  settings: RunnerSettings
  defaults: RunnerSettings
  docker: { ok: boolean; host: string; version: string | null; error: string | null }
}

export type HealthResponse = {
  ok: boolean;
  docker: { ok: boolean; host: string; version: string | null; error: string | null };
  queue: { active: number; queued: number };
  oauth: { enabled: { id: string; label: string }[] };
  serverTokens: { github: boolean; gitlab: boolean };
  version: string;
};

export type SessionUser = {
  name: string | null;
  email: string;
  image?: string | null;
};

export type CredentialKind = 'oauth' | 'token' | 'password' | 'custom'
export type CredentialProvider = 'gitlab' | 'github' | 'custom'

export type Credential = {
  id: string
  name: string
  kind: CredentialKind
  provider: CredentialProvider
  base_url: string
  username: string | null
  client_id: string | null
  headers: string | null
  hasToken: boolean
  hasClientSecret: boolean
  headerKeys: string[]
  created_at: string
  updated_at: string
}

/** A repository listed for the signed-in user by /api/repos. */
export type RepoItem = {
  fullName: string;
  owner: string;
  name: string;
  private: boolean;
  url: string;
  provider: 'github' | 'gitlab';
  defaultBranch: string | null;
  updatedAt: string | null;
};

export type RepoCheckStatus = 'pass' | 'warn' | 'fail';

/** Result of the pre-scan readiness check (no credentials are returned). */
export type RepoCheck = {
  repo: {
    fullName: string;
    provider: 'github' | 'gitlab';
    host: string;
    url: string;
  };
  checks: {
    reachable: { status: RepoCheckStatus; message: string };
    authentication: { status: RepoCheckStatus; source: string; message: string };
    permission: { status: RepoCheckStatus; message: string };
    visibility: { status: RepoCheckStatus; message: string };
  };
  ready: boolean;
  needsAuth: boolean;
  credential?: { id: string; name: string; baseUrl: string } | null;
  /** OAuth option derived from the repo host when OAuth login was not used. */
  oauth: {
    provider: 'github' | 'gitlab';
    host: string;
    baseUrl: string;
    configured: boolean;
    url: string;
    viaLogin: boolean;
  } | null;
  error?: string;
};
