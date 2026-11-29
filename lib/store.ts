import { randomUUID } from 'node:crypto';
import { db, now } from './db';
import { STAGES, type StageKey } from './config';
import { summarize, type Finding, type Stats, type Severity } from './severity';
import type { ParsedRepo, Provider } from './repo';

export type ScanOptions = {
  mode: 'quick' | 'standard' | 'full';
  dockerfile?: string | null;
  buildContext?: string | null;
};

export type ScanRow = {
  id: string;
  repo_url: string;
  provider: Provider;
  owner: string;
  name: string;
  ref: string | null;
  options: ScanOptions;
  status: string;
  stage: StageKey | null;
  progress: number;
  error: string | null;
  commit_sha: string | null;
  default_branch: string | null;
  image_tag: string | null;
  clone_path: string | null;
  needs_token: number;
  cloned_with_token: number;
  session_id: string | null;
  user_id: string | null;
  stats: Stats | null;
  score: number | null;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
  stages?: StageRow[];
};

export type StageRow = {
  scan_id: string;
  key: StageKey;
  status: string;
  detail: string | null;
  started_at: string | null;
  finished_at: string | null;
  duration_ms: number | null;
};

export type FindingRow = Finding & { id: string; scan_id: string; line: number | null };

export function createScan({
  repo, ref, options, needsToken = false, sessionId = null, userId = null,
}: {
  repo: ParsedRepo;
  ref?: string | null;
  options: ScanOptions;
  needsToken?: boolean;
  sessionId?: string | null;
  userId?: string | null;
}): ScanRow {
  const id = randomUUID();
  const createdAt = now();

  db.prepare(`
    INSERT INTO scans (id, repo_url, provider, owner, name, ref, options, status, created_at, needs_token, session_id, user_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'queued', ?, ?, ?, ?)
  `).run(
    id, repo.webUrl, repo.provider, repo.owner, repo.name,
    ref || null, JSON.stringify(options), createdAt,
    needsToken ? 1 : 0, sessionId, userId,
  );

  const planned = plannedStages(options);
  const insertStage = db.prepare('INSERT INTO stages (scan_id, key, status) VALUES (?, ?, ?)');
  for (const key of STAGES) {
    insertStage.run(id, key, planned.includes(key) ? 'pending' : 'skipped');
  }
  return getScan(id) as ScanRow;
}

export function plannedStages(options: ScanOptions): StageKey[] {
  const route = options.mode || 'standard';
  const stages: StageKey[] = ['prepare', 'secrets', 'sast'];
  if (route === 'standard' || route === 'full') stages.push('dependencies', 'misconfig');
  if (route === 'full') stages.push('build', 'image');
  return stages;
}

function safeParse(value: unknown): any {
  if (typeof value !== 'string') return value ?? null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

export function getScan(id: string): ScanRow | null {
  const scan = db.prepare('SELECT * FROM scans WHERE id = ?').get(id) as any;
  if (!scan) return null;
  scan.options = safeParse(scan.options);
  scan.stats = scan.stats ? safeParse(scan.stats) : null;
  scan.stages = db
    .prepare('SELECT * FROM stages WHERE scan_id = ? ORDER BY rowid')
    .all(id) as StageRow[];
  return scan as ScanRow;
}

export function listScans({ limit = 50, offset = 0 }: { limit?: number; offset?: number } = {}): ScanRow[] {
  return (db
    .prepare('SELECT * FROM scans ORDER BY created_at DESC LIMIT ? OFFSET ?')
    .all(limit, offset) as any[])
    .map((s) => ({
      ...s,
      options: safeParse(s.options),
      stats: s.stats ? safeParse(s.stats) : null,
    }));
}

export function countScans(): number {
  return (db.prepare('SELECT COUNT(*) AS c FROM scans').get() as { c: number }).c;
}

export function updateScan(id: string, fields: Record<string, unknown>): void {
  const keys = Object.keys(fields);
  if (!keys.length) return;
  const set = keys.map((k) => `${k} = ?`).join(', ');
  const values = keys.map((k) => {
    const v = fields[k];
    return typeof v === 'object' && v !== null ? JSON.stringify(v) : (v as any);
  });
  db.prepare(`UPDATE scans SET ${set} WHERE id = ?`).run(...values, id);
}

export function setStage(id: string, key: StageKey, fields: Record<string, unknown>): void {
  const keys = Object.keys(fields);
  if (!keys.length) return;
  const set = keys.map((k) => `${k} = ?`).join(', ');
  const values = keys.map((k) => fields[k] as any);
  db.prepare(`UPDATE stages SET ${set} WHERE scan_id = ? AND key = ?`).run(...values, id, key);
}

export function addFindings(scanId: string, findings: Finding[]): number {
  if (!findings.length) return 0;

  const insert = db.prepare(`
    INSERT INTO findings (id, scan_id, category, severity, title, description, file, line,
      resource, rule_id, cve, package_name, installed_version, fixed_version, url, fingerprint, raw)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  let count = 0;
  const seen = new Set<string>();

  for (const f of findings) {
    const fp = f.fingerprint || `${f.category}:${f.file}:${f.line}:${f.rule_id}:${f.title}`;
    if (seen.has(fp)) continue;
    seen.add(fp);

    insert.run(
      randomUUID(), scanId, f.category, f.severity, f.title, f.description || null,
      f.file || null, f.line || null, f.resource || null, f.rule_id || null, f.cve || null,
      f.package_name || null, f.installed_version || null, f.fixed_version || null,
      f.url || null, fp, f.raw ? JSON.stringify(f.raw) : null,
    );
    count += 1;
  }
  return count;
}

const SEVERITY_ORDER_SQL = `CASE severity WHEN 'critical' THEN 0 WHEN 'high' THEN 1
  WHEN 'medium' THEN 2 WHEN 'low' THEN 3 ELSE 4 END`;

function findingFilter(scanId: string, severity?: string, category?: string) {
  const where = ['scan_id = ?'];
  const args: any[] = [scanId];
  if (severity) {
    where.push('severity = ?');
    args.push(severity);
  }
  if (category) {
    where.push('category = ?');
    args.push(category);
  }
  return { clause: where.join(' AND '), args };
}

export function getFindings(
  scanId: string,
  { severity, category, limit = 1000, offset = 0 }:
    { severity?: string; category?: string; limit?: number; offset?: number } = {},
): FindingRow[] {
  const { clause, args } = findingFilter(scanId, severity, category);
  const sql = `SELECT * FROM findings WHERE ${clause}
    ORDER BY ${SEVERITY_ORDER_SQL}, category, file
    LIMIT ? OFFSET ?`;
  return db.prepare(sql).all(...args, limit, offset) as FindingRow[];
}

export function countFindings(
  scanId: string,
  { severity, category }: { severity?: string; category?: string } = {},
): number {
  const { clause, args } = findingFilter(scanId, severity, category);
  return (db.prepare(`SELECT COUNT(*) AS c FROM findings WHERE ${clause}`).get(...args) as { c: number }).c;
}

export function getAllFindings(scanId: string): FindingRow[] {
  return db.prepare('SELECT * FROM findings WHERE scan_id = ?').all(scanId) as FindingRow[];
}

export function recomputeStats(scanId: string): Stats {
  const fresh = summarize(getAllFindings(scanId));
  // `stats` also carries checkout metadata (dockerfiles, repo details). Keep
  // those when recalculating the finding summary, or they would be wiped.
  const existing = getScan(scanId)?.stats as Record<string, unknown> | null;
  const stats = {
    ...fresh,
    ...(existing && typeof existing === 'object'
      ? Object.fromEntries(
          Object.entries(existing).filter(([k]) => !['total', 'bySeverity', 'byCategory', 'score', 'grade'].includes(k)),
        )
      : {}),
  };
  updateScan(scanId, { stats, score: fresh.score });
  return stats as Stats;
}

export type EventRow = {
  id: number;
  scan_id: string;
  ts: string;
  level: string;
  stage: string | null;
  message: string;
};

export function addEvent(
  scanId: string,
  level: string,
  message: string,
  stage: string | null = null,
): void {
  db.prepare('INSERT INTO events (scan_id, ts, level, stage, message) VALUES (?, ?, ?, ?, ?)')
    .run(scanId, now(), level, stage, String(message).slice(0, 2000));
}

export function getEvents(scanId: string, afterId = 0, limit = 500): EventRow[] {
  return db
    .prepare('SELECT * FROM events WHERE scan_id = ? AND id > ? ORDER BY id LIMIT ?')
    .all(scanId, afterId, limit) as EventRow[];
}

export function deleteScan(id: string): void {
  db.prepare('DELETE FROM scans WHERE id = ?').run(id);
}

export type DashboardStats = {
  totals: { scans: number; completed: number; failed: number; active: number };
  bySeverity: Record<Severity, number>;
  byCategory: Record<string, number>;
  avgScore: number | null;
  recent: any[];
  trend: { id: string; name: string; score: number; finished_at: string }[];
};

export function dashboardStats(): DashboardStats {
  const totals = db.prepare(`
    SELECT
      COUNT(*) AS scans,
      COALESCE(SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END), 0) AS completed,
      COALESCE(SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END), 0) AS failed,
      COALESCE(SUM(CASE WHEN status IN ('queued','running') THEN 1 ELSE 0 END), 0) AS active
    FROM scans
  `).get() as DashboardStats['totals'];

  const bySeverity: Record<Severity, number> = {
    critical: 0, high: 0, medium: 0, low: 0, unknown: 0,
  };
  for (const row of db.prepare('SELECT severity, COUNT(*) AS c FROM findings GROUP BY severity').all() as any[]) {
    if (row.severity in bySeverity) bySeverity[row.severity as Severity] = row.c;
  }

  const byCategory: Record<string, number> = {};
  for (const row of db.prepare('SELECT category, COUNT(*) AS c FROM findings GROUP BY category').all() as any[]) {
    byCategory[row.category] = row.c;
  }

  const avg = db.prepare(`
    SELECT AVG(score) AS s FROM scans WHERE status = 'completed' AND score IS NOT NULL
  `).get() as { s: number | null };

  const recent = (db.prepare(`
    SELECT id, name, owner, provider, status, score, created_at, finished_at, stats
    FROM scans ORDER BY created_at DESC LIMIT 8
  `).all() as any[]).map((s) => ({ ...s, stats: s.stats ? safeParse(s.stats) : null }));

  const trend = (db.prepare(`
    SELECT id, name, score, finished_at FROM scans
    WHERE status = 'completed' AND score IS NOT NULL
    ORDER BY finished_at DESC LIMIT 20
  `).all() as any[]).reverse();

  return {
    totals,
    bySeverity,
    byCategory,
    avgScore: avg.s ? Math.round(avg.s) : null,
    recent,
    trend,
  };
}
