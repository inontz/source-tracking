import type { ScanRow, FindingRow } from './store';
import type { Severity } from './severity';

const SEV_ORDER: Severity[] = ['critical', 'high', 'medium', 'low', 'unknown'];

const SEV_COLOR: Record<string, string> = {
  critical: '#dc2626',
  high: '#ea580c',
  medium: '#d97706',
  low: '#2563eb',
  unknown: '#64748b',
};

const CATEGORY_LABEL: Record<string, string> = {
  secret: 'Secret',
  sast: 'SAST',
  dependency: 'Dependency',
  misconfig: 'Misconfiguration',
  image: 'Container image',
};

function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderReportHtml(scan: ScanRow, findings: FindingRow[]): string {
  const stats = scan.stats || { bySeverity: {} as any, total: findings.length, score: null as any, grade: '-' };
  const bySev = (stats as any).bySeverity || {};
  const total = findings.length;
  const generated = new Date().toLocaleString('en-GB', { timeZoneName: 'short' });

  const order = (f: FindingRow) => SEV_ORDER.indexOf(f.severity);
  const rows = [...findings]
    .sort((a, b) => order(a) - order(b) || String(a.category).localeCompare(b.category))
    .map((f) => {
      const loc = f.file ? `${f.file}${f.line ? ':' + f.line : ''}` : f.resource || '';
      const detail = [
        f.description ? `<p class="desc">${esc(f.description).replace(/\n/g, '<br>')}</p>` : '',
        f.fixed_version ? `<p class="meta">Fixed in <b>${esc(f.fixed_version)}</b></p>` : '',
        f.rule_id ? `<p class="meta">Rule: <code>${esc(f.rule_id)}</code></p>` : '',
        f.cve ? `<p class="meta">CVE: ${esc(f.cve)}</p>` : '',
        f.url ? `<p class="meta"><a href="${esc(f.url)}" rel="noreferrer noopener" target="_blank">Reference</a></p>` : '',
      ].filter(Boolean).join('');

      return `<article class="finding sev-${esc(f.severity)}">
  <header>
    <span class="badge" style="background:${SEV_COLOR[f.severity] || SEV_COLOR.unknown}">${esc(f.severity)}</span>
    <span class="cat">${esc(CATEGORY_LABEL[f.category] || f.category)}</span>
    <h3>${esc(f.title)}</h3>
  </header>
  ${loc ? `<p class="loc">${esc(loc)}</p>` : ''}
  ${detail}
</article>`;
    })
    .join('\n');

  const bars = SEV_ORDER.map((s) => {
    const count = bySev[s] || 0;
    const pct = total ? Math.round((count / total) * 100) : 0;
    return `<div class="bar-row">
      <span class="bar-label">${s}</span>
      <div class="bar-track"><div class="bar-fill" style="width:${pct}%;background:${SEV_COLOR[s]}"></div></div>
      <span class="bar-count">${count}</span>
    </div>`;
  }).join('\n');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Scan report — ${esc(scan.owner)}/${esc(scan.name)}</title>
<style>
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body { margin: 0; font: 15px/1.6 ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
    background: #f8fafc; color: #0f172a; }
  .wrap { max-width: 960px; margin: 0 auto; padding: 40px 24px 80px; }
  header.top { border-bottom: 1px solid #e2e8f0; padding-bottom: 24px; margin-bottom: 32px; }
  h1 { margin: 0 0 6px; font-size: 26px; letter-spacing: -0.02em; }
  .sub { color: #64748b; font-size: 14px; }
  .sub code { background: #eef2f7; padding: 1px 6px; border-radius: 4px; }
  .summary { display: grid; grid-template-columns: 200px 1fr; gap: 28px; margin-bottom: 36px; align-items: start; }
  .score-box { background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 24px; text-align: center; }
  .score { font-size: 52px; font-weight: 800; line-height: 1; letter-spacing: -0.03em; }
  .grade { font-size: 14px; color: #64748b; margin-top: 6px; }
  .bars { background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 20px 24px; }
  .bar-row { display: grid; grid-template-columns: 80px 1fr 40px; gap: 12px; align-items: center; margin: 8px 0; }
  .bar-label { text-transform: capitalize; font-size: 13px; color: #475569; }
  .bar-track { height: 9px; border-radius: 99px; background: #eef2f7; overflow: hidden; }
  .bar-fill { height: 100%; border-radius: 99px; }
  .bar-count { text-align: right; font-variant-numeric: tabular-nums; font-size: 13px; color: #334155; }
  h2 { font-size: 17px; margin: 0 0 16px; letter-spacing: -0.01em; }
  .finding { background: #fff; border: 1px solid #e2e8f0; border-left-width: 4px; border-radius: 10px;
    padding: 16px 18px; margin-bottom: 12px; break-inside: avoid; }
  .finding.sev-critical { border-left-color: ${SEV_COLOR.critical}; }
  .finding.sev-high { border-left-color: ${SEV_COLOR.high}; }
  .finding.sev-medium { border-left-color: ${SEV_COLOR.medium}; }
  .finding.sev-low { border-left-color: ${SEV_COLOR.low}; }
  .finding.sev-unknown { border-left-color: ${SEV_COLOR.unknown}; }
  .finding header { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .badge { color: #fff; font-size: 11px; font-weight: 700; text-transform: uppercase;
    padding: 2px 8px; border-radius: 99px; letter-spacing: 0.04em; }
  .cat { font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; color: #94a3b8; }
  .finding h3 { font-size: 15px; margin: 4px 0 0; width: 100%; }
  .loc { font-family: ui-monospace, monospace; font-size: 12.5px; color: #2563eb;
    background: #eff6ff; display: inline-block; padding: 2px 8px; border-radius: 5px; margin: 10px 0 0; }
  .desc { color: #334155; margin: 10px 0 0; font-size: 14px; }
  .meta { color: #64748b; font-size: 13px; margin: 6px 0 0; }
  .meta code { background: #f1f5f9; padding: 1px 5px; border-radius: 4px; }
  .empty { background: #f0fdf4; border: 1px solid #bbf7d0; color: #166534;
    border-radius: 12px; padding: 32px; text-align: center; font-size: 16px; }
  footer { margin-top: 40px; color: #94a3b8; font-size: 12px; text-align: center; }
  @media print { body { background: #fff; } .finding, .score-box, .bars { box-shadow: none; } }
  @media (max-width: 640px) { .summary { grid-template-columns: 1fr; } }
</style>
</head>
<body>
<div class="wrap">
  <header class="top">
    <h1>Security scan report</h1>
    <div class="sub">
      ${esc(scan.owner)}/${esc(scan.name)} · ${esc(scan.provider)} ·
      <code>${esc(scan.commit_sha ? scan.commit_sha.slice(0, 12) : 'no commit')}</code><br>
      ${esc(scan.repo_url)} · generated ${esc(generated)}
    </div>
  </header>

  <section class="summary">
    <div class="score-box">
      <div class="score">${stats.score ?? '—'}</div>
      <div class="grade">Grade ${esc(stats.grade || '-')} · ${total} finding${total === 1 ? '' : 's'}</div>
    </div>
    <div class="bars">${bars}</div>
  </section>

  <h2>Findings</h2>
  ${total === 0 ? '<div class="empty">No findings — clean scan. 🎉</div>' : rows}

  <footer>Generated by source-tracking · ${esc(scan.repo_url)}</footer>
</div>
</body>
</html>`;
}

export function renderMarkdown(scan: ScanRow, findings: FindingRow[]): string {
  const stats = (scan.stats || {}) as any;
  const lines = [
    `# Security scan report — ${scan.owner}/${scan.name}`,
    '',
    `- Repository: ${scan.repo_url}`,
    `- Provider: ${scan.provider}`,
    `- Commit: \`${scan.commit_sha || 'n/a'}\``,
    `- Score: **${stats.score ?? 'n/a'}** (${stats.grade || '-'})`,
    `- Findings: ${stats.total ?? findings.length}`,
    '',
    '## Severity breakdown',
    '',
    '| Severity | Count |',
    '| --- | --- |',
    ...SEV_ORDER.map((s) => `| ${s} | ${stats.bySeverity?.[s] ?? 0} |`),
    '',
    '## Findings',
    '',
  ];

  if (!findings.length) {
    lines.push('No findings. 🎉');
  } else {
    for (const f of findings) {
      const loc = f.file ? `${f.file}${f.line ? ':' + f.line : ''}` : f.resource || '';
      lines.push(`### [${f.severity.toUpperCase()}] ${f.title}`);
      lines.push(`- Category: ${f.category}`);
      if (loc) lines.push(`- Location: \`${loc}\``);
      if (f.rule_id) lines.push(`- Rule: ${f.rule_id}`);
      if (f.cve) lines.push(`- CVE: ${f.cve}`);
      if (f.fixed_version) lines.push(`- Fixed in: ${f.fixed_version}`);
      if (f.url) lines.push(`- Reference: ${f.url}`);
      if (f.description) lines.push('', f.description);
      lines.push('');
    }
  }
  return lines.join('\n');
}
