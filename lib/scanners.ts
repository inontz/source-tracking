import fs from 'node:fs';
import path from 'node:path';
import { run, firstLine } from './exec';
import { normalizeSeverity, type Finding } from './severity';
import { config } from './config';

type ScannerCtx = {
  cwd: string;
  workDir: string;
  log: (message: string) => void;
  signal?: AbortSignal;
};

type ScanResult = { findings: Finding[]; error?: string; meta?: Record<string, unknown> };

function readJson(file: string): any {
  try {
    const text = fs.readFileSync(file, 'utf8');
    if (!text.trim()) return null;
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Redact obvious secrets in evidence text so the UI never leaks them. */
function redact(value: unknown): string | null {
  if (!value) return null;
  const s = String(value);
  if (s.length <= 8) return '***';
  return `${s.slice(0, 3)}${'*'.repeat(Math.min(24, s.length - 6))}${s.slice(-3)}`;
}

export async function runGitleaks({ cwd, workDir, log, signal }: ScannerCtx): Promise<ScanResult> {
  const report = path.join(workDir, 'gitleaks.json');
  const res = await run(
    config.gitleaksBin,
    ['detect', '--source', cwd, '--report-format', 'json', '--report-path', report,
      '--no-banner', '--redact', '--exit-code', '0'],
    { timeoutMs: config.scanTimeoutMs, signal },
  );
  log(`gitleaks finished with exit code ${res.code}`);
  if (res.code === 124) return { findings: [], error: 'Secret scan timed out' };

  const data = readJson(report);
  if (!Array.isArray(data)) {
    const msg = firstLine(res.stderr, 'gitleaks did not produce a report');
    if (res.code !== 0 && res.code !== 1) return { findings: [], error: msg };
    return { findings: [] };
  }

  const findings: Finding[] = data.map((leak: any, i: number) => ({
    category: 'secret',
    severity: 'critical',
    title: leak.RuleID ? `Hardcoded secret: ${leak.RuleID}` : 'Hardcoded secret detected',
    description: leak.Description || `Potential ${leak.RuleID || 'credential'} committed to the repository.`,
    file: leak.File || null,
    line: leak.StartLine || null,
    resource: leak.Match ? redact(leak.Match) : null,
    rule_id: leak.RuleID || null,
    url: leak.Link || null,
    fingerprint: leak.Fingerprint || `gitleaks:${leak.File}:${leak.StartLine}:${leak.RuleID}:${i}`,
    raw: null,
  }));
  return { findings };
}

export async function runSemgrep({ cwd, workDir, log, signal }: ScannerCtx): Promise<ScanResult> {
  const report = path.join(workDir, 'semgrep.json');
  const args = [
    '--config', 'p/default',
    '--config', 'p/secrets',
    '--json',
    '--quiet',
    '--no-rewrite-rule-ids',
    '--max-target-bytes', '2000000',
    '--output', report,
    '--disable-version-check',
    '--metrics', 'off',
    cwd,
  ];
  const res = await run(config.semgrepBin, args, {
    timeoutMs: config.scanTimeoutMs,
    signal,
    env: { SEMGREP_SEND_METRICS: 'off' },
  });
  log(`semgrep finished with exit code ${res.code}`);
  if (res.code === 124) return { findings: [], error: 'Static analysis timed out' };

  const data = readJson(report);
  if (!data || !Array.isArray(data.results)) {
    return { findings: [], error: firstLine(res.stderr, 'semgrep did not produce results') };
  }

  const findings: Finding[] = data.results.map((r: any, i: number) => {
    const sev = normalizeSeverity(r.extra?.severity);
    const meta = r.extra?.metadata || {};
    return {
      category: 'sast',
      severity: sev === 'unknown' ? 'medium' : sev,
      title: r.extra?.message ? String(r.extra.message).slice(0, 200) : r.check_id,
      description: [
        r.extra?.message,
        Array.isArray(meta.cwe) ? `CWE: ${meta.cwe.join(', ')}` : null,
        Array.isArray(meta.owasp) ? `OWASP: ${meta.owasp.join(', ')}` : null,
      ].filter(Boolean).join('\n'),
      file: r.path,
      line: r.start?.line || null,
      resource: r.check_id,
      rule_id: r.check_id,
      url: meta.source || null,
      fingerprint: `${r.check_id}:${r.path}:${r.start?.line}:${i}`,
      raw: null,
    };
  });
  return { findings };
}

function normalizeTrivyResult(result: any, category: Finding['category']): Finding[] {
  const out: Finding[] = [];

  for (const v of result.Vulnerabilities || []) {
    out.push({
      category,
      severity: normalizeSeverity(v.Severity),
      title: `${v.VulnerabilityID}${v.Title ? ' — ' + v.Title : ''}`.slice(0, 200),
      description: (v.Description || '').slice(0, 1200),
      file: result.Target,
      line: null,
      resource: v.PkgName,
      rule_id: v.VulnerabilityID,
      cve: v.VulnerabilityID,
      package_name: v.PkgName,
      installed_version: v.InstalledVersion,
      fixed_version: v.FixedVersion || null,
      url: v.PrimaryURL || null,
      fingerprint: `trivy:${result.Target}:${v.VulnerabilityID}:${v.PkgName}`,
      raw: null,
    });
  }

  for (const m of result.Misconfigurations || []) {
    out.push({
      category: 'misconfig',
      severity: normalizeSeverity(m.Severity),
      title: m.Title || m.ID,
      description: [m.Description, m.Message, m.Resolution ? `Fix: ${m.Resolution}` : null]
        .filter(Boolean).join('\n').slice(0, 1200),
      file: result.Target,
      line: m.CauseMetadata?.StartLine || null,
      resource: m.ID,
      rule_id: m.ID,
      url: m.PrimaryURL || null,
      fingerprint: `misconfig:${result.Target}:${m.ID}:${m.CauseMetadata?.StartLine ?? ''}`,
      raw: null,
    });
  }

  for (const s of result.Secrets || []) {
    out.push({
      category: 'secret',
      severity: normalizeSeverity(s.Severity || 'high'),
      title: s.Title || 'Secret detected',
      description: s.Match ? `Matched: ${redact(s.Match)}` : '',
      file: result.Target,
      line: s.StartLine || null,
      resource: s.RuleID || null,
      rule_id: s.RuleID || null,
      url: s.Link || null,
      fingerprint: `trivy-secret:${result.Target}:${s.RuleID}:${s.StartLine ?? ''}`,
      raw: null,
    });
  }

  return out;
}

export async function runTrivyFs({ cwd, workDir, log, signal }: ScannerCtx): Promise<ScanResult> {
  const report = path.join(workDir, 'trivy-fs.json');
  const res = await run(
    config.trivyBin,
    ['fs', '--format', 'json', '--quiet', '--scanners', 'vuln,secret',
      '--output', report, cwd],
    { timeoutMs: config.scanTimeoutMs, signal, env: { TRIVY_NO_PROGRESS: 'true' } },
  );
  log(`trivy fs finished with exit code ${res.code}`);
  if (res.code === 124) return { findings: [], error: 'Dependency scan timed out' };

  const data = readJson(report);
  if (!data) return { findings: [], error: firstLine(res.stderr, 'trivy fs produced no report') };
  const findings = (data.Results || []).flatMap((r: any) => normalizeTrivyResult(r, 'dependency'));
  return { findings };
}

export async function runTrivyConfig({ cwd, workDir, log, signal }: ScannerCtx): Promise<ScanResult> {
  const report = path.join(workDir, 'trivy-config.json');
  const res = await run(
    config.trivyBin,
    ['config', '--format', 'json', '--quiet', '--output', report, cwd],
    { timeoutMs: config.scanTimeoutMs, signal, env: { TRIVY_NO_PROGRESS: 'true' } },
  );
  log(`trivy config finished with exit code ${res.code}`);
  if (res.code === 124) return { findings: [], error: 'Misconfiguration scan timed out' };

  const data = readJson(report);
  if (!data) return { findings: [], error: firstLine(res.stderr, 'trivy config produced no report') };
  const findings = (data.Results || [])
    .flatMap((r: any) => normalizeTrivyResult(r, 'misconfig'))
    .filter((f: Finding) => f.category === 'misconfig');
  return { findings };
}

export async function runTrivyImage(
  { imageTar, imageLabel, workDir, log, signal }: Omit<ScannerCtx, 'cwd'> & { imageTar: string; imageLabel: string },
): Promise<ScanResult> {
  const report = path.join(workDir, 'trivy-image.json');
  const res = await run(
    config.trivyBin,
    ['image', '--input', imageTar, '--format', 'json', '--quiet', '--scanners', 'vuln,secret',
      '--output', report],
    { timeoutMs: config.scanTimeoutMs, signal, env: { TRIVY_NO_PROGRESS: 'true' } },
  );
  log(`trivy image finished with exit code ${res.code}`);
  if (res.code === 124) return { findings: [], error: 'Container image scan timed out' };

  const data = readJson(report);
  if (!data) return { findings: [], error: firstLine(res.stderr, 'trivy image produced no report') };

  const findings = (data.Results || []).flatMap((r: any) =>
    normalizeTrivyResult(r, 'image').map((f) => ({
      ...f,
      resource: `${f.resource} (${imageLabel})`,
    })),
  );
  return { findings, meta: { os: data.Metadata?.OS || null, imageLabel } };
}
