import { db, now } from './db';
import { config } from './config';

export type RunnerSettings = {
  dockerHost: string;
  dockerBin: string;
  maxConcurrentScans: number;
};

export const DEFAULT_RUNNER_SETTINGS: RunnerSettings = {
  dockerHost: config.dockerHost,
  dockerBin: config.dockerBin,
  maxConcurrentScans: config.maxConcurrentScans,
};

/** Settings stored in SQLite override the environment defaults. */
export function getRunnerSettings(): RunnerSettings {
  const out = { ...DEFAULT_RUNNER_SETTINGS };
  try {
    const rows = db.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[];
    for (const row of rows) {
      if (row.key === 'runner.dockerHost' && row.value) out.dockerHost = row.value;
      if (row.key === 'runner.dockerBin' && row.value) out.dockerBin = row.value;
      if (row.key === 'runner.maxConcurrentScans') {
        const n = Number.parseInt(row.value, 10);
        if (Number.isFinite(n) && n > 0) out.maxConcurrentScans = Math.min(20, n);
      }
    }
  } catch {
    /* table missing during early boot */
  }
  return out;
}

export function saveRunnerSettings(input: Partial<RunnerSettings>): RunnerSettings {
  const current = getRunnerSettings();
  const next: RunnerSettings = {
    dockerHost: String(input.dockerHost ?? current.dockerHost).trim() || current.dockerHost,
    dockerBin: String(input.dockerBin ?? current.dockerBin).trim() || current.dockerBin,
    maxConcurrentScans: Math.min(20, Math.max(1, Number(input.maxConcurrentScans) || current.maxConcurrentScans)),
  };
  const statement = db.prepare(`
    INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `);
  const ts = now();
  statement.run('runner.dockerHost', next.dockerHost, ts);
  statement.run('runner.dockerBin', next.dockerBin, ts);
  statement.run('runner.maxConcurrentScans', String(next.maxConcurrentScans), ts);
  return next;
}
