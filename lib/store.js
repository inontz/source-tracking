import { randomUUID } from 'node:crypto';
import { db, now } from './db.js';
import { STAGES } from './config.js';
import { summarize } from './severity.js';

export function createScan({ repo, ref, options, needsToken = false, sessionId = null }) {
  const id = randomUUID();
  const createdAt = now();
  db.prepare(`
    INSERT INTO scans (id, repo_url, provider, owner, name, ref, options, status, created_at, needs_token, session_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'queued', ?, ?, ?)
  `).run(
    id,
    repo.webUrl,
    repo.provider,
    repo.owner,
    repo.name,
    ref || null,
    JSON.stringify(options),
    createdAt,
    needsToken ? 1 : 0,
    sessionId,
  );

  const planned = plannedStages(options);
  const insertStage = db.prepare(
    'INSERT INTO stages (scan_id, key, status) VALUES (?, ?, ?)',
  );
  for (const key of STAGES) {
    insertStage.run(id, key, planned.includes(key) ? 'pending' : 'skipped');
  }
  return getScan(id);
}

export function plannedStages(options) {
  const route = options.mode || 'standard';
  const stages = ['prepare', 'secrets', 'sast'];
  if (route === 'standard' || route === 'full') stages.push('dependencies', 'misconfig');
  if (route === 'full') stages.push('build', 'image');
  return stages;
}

export function getScan(id) {
  const scan = db.prepare('SELECT * FROM scans WHERE id = ?').get(id);
  if (!scan) return null;
  scan.options = safeParse(scan.options);
  scan.stats = scan.stats ? safeParse(scan.stats) : null;
  scan.stages = db
    .prepare('SELECT * FROM stages WHERE scan_id = ? ORDER BY rowid')
    .all(id);
  return scan;
}

export function listScans({ limit = 50, offset = 0 } = {}) {
  return db
    .prepare('SELECT * FROM scans ORDER BY created_at DESC LIMIT ? OFFSET ?')
    .all(limit, offset)
    .map((s) => ({
      ...s,
      options: safeParse(s.options),
      stats: s.stats ? safeParse(s.stats) : null,
    }));
}

export function countScans() {
  return db.prepare('SELECT COUNT(*) AS c FROM scans').get().c;
}

export function updateScan(id, fields) {
  const keys = Object.keys(fields);
  if (!keys.length) return;
  const set = keys.map((k) => `${k} = ?`).join(', ');
  const values = keys.map((k) => {
    const v = fields[k];
    return typeof v === 'object' && v !== null ? JSON.stringify(v) : v;
  });
  db.prepare(`UPDATE scans SET ${set} WHERE id = ?`).run(...values, id);
}

export function setStage(id, key, fields) {
  const keys = Object.keys(fields);
  if (!keys.length) return;
  const set = keys.map((k) => `${k} = ?`).join(', ');
  const values = keys.map((k) => fields[k]);
  db.prepare(`UPDATE stages SET ${set} WHERE scan_id = ? AND key = ?`).run(...values, id, key);
}

export function addFindings(scanId, findings) {
  if (!findings.length) return 0;
  const insert = db.prepare(`
    INSERT INTO findings (id, scan_id, category, severity, title, description, file, line,
      resource, rule_id, cve, package_name, installed_version, fixed_version, url, fingerprint, raw)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  let count = 0;
  const seen = new Set();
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

export function getFindings(scanId, { severity, category, limit = 1000, offset = 0 } = {}) {
  const where = ['scan_id = ?'];
  const args = [scanId];
  if (severity) {
    where.push('severity = ?');
    args.push(severity);
  }
  if (category) {
    where.push('category = ?');
    args.push(category);
  }
  const sql = `SELECT * FROM findings WHERE ${where.join(' AND ')}
    ORDER BY CASE severity WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2
      WHEN 'low' THEN 3 ELSE 4 END, category, file
    LIMIT ? OFFSET ?`;
  return db.prepare(sql).all(...args, limit, offset);
}

export function countFindings(scanId, { severity, category } = {}) {
  const where = ['scan_id = ?'];
  const args = [scanId];
  if (severity) {
    where.push('severity = ?');
    args.push(severity);
  }
  if (category) {
    where.push('category = ?');
    args.push(category);
  }
  return db.prepare(`SELECT COUNT(*) AS c FROM findings WHERE ${where.join(' AND ')}`).get(...args).c;
}

export function getAllFindings(scanId) {
  return db.prepare('SELECT * FROM findings WHERE scan_id = ?').all(scanId);
}

export function recomputeStats(scanId) {
  const findings = getAllFindings(scanId);
  const stats = summarize(findings);
  updateScan(scanId, { stats, score: stats.score });
  return stats;
}

export function addEvent(scanId, level, message, stage = null) {
  db.prepare('INSERT INTO events (scan_id, ts, level, stage, message) VALUES (?, ?, ?, ?, ?)')
    .run(scanId, now(), level, stage, String(message).slice(0, 2000));
}

export function getEvents(scanId, afterId = 0, limit = 500) {
  return db
    .prepare('SELECT * FROM events WHERE scan_id = ? AND id > ? ORDER BY id LIMIT ?')
    .all(scanId, afterId, limit);
}

export function deleteScan(id) {
  db.prepare('DELETE FROM scans WHERE id = ?').run(id);
}

export function dashboardStats() {
  const totals = db.prepare(`
    SELECT
      COUNT(*) AS scans,
      COALESCE(SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END), 0) AS completed,
      COALESCE(SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END), 0) AS failed,
      COALESCE(SUM(CASE WHEN status IN ('queued','running') THEN 1 ELSE 0 END), 0) AS active
    FROM scans
  `).get();

  const sev = db.prepare(`
    SELECT severity, COUNT(*) AS c FROM findings GROUP BY severity
  `).all();
  const bySeverity = { critical: 0, high: 0, medium: 0, low: 0, unknown: 0 };
  for (const row of sev) bySeverity[row.severity] = row.c;

  const cat = db.prepare(`
    SELECT category, COUNT(*) AS c FROM findings GROUP BY category
  `).all();
  const byCategory = {};
  for (const row of cat) byCategory[row.category] = row.c;

  const avg = db.prepare(`
    SELECT AVG(score) AS s FROM scans WHERE status = 'completed' AND score IS NOT NULL
  `).get();

  const recent = db.prepare(`
    SELECT id, name, owner, provider, status, score, created_at, finished_at, stats
    FROM scans ORDER BY created_at DESC LIMIT 8
  `).all().map((s) => ({ ...s, stats: s.stats ? safeParse(s.stats) : null }));

  const trend = db.prepare(`
    SELECT id, name, score, finished_at FROM scans
    WHERE status = 'completed' AND score IS NOT NULL
    ORDER BY finished_at DESC LIMIT 20
  `).all().reverse();

  return {
    totals,
    bySeverity,
    byCategory,
    avgScore: avg.s ? Math.round(avg.s) : null,
    recent,
    trend,
  };
}

function safeParse(value) {
  try {
    return typeof value === 'string' ? JSON.parse(value) : value;
  } catch {
    return null;
  }
}
