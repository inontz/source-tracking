export const SEV_ORDER = ['critical', 'high', 'medium', 'low', 'unknown'];

export const SEV_COLOR = {
  critical: 'var(--critical)',
  high: 'var(--high)',
  medium: 'var(--medium)',
  low: 'var(--low)',
  unknown: 'var(--unknown)',
};

export const SEV_HEX = {
  critical: '#f43f5e',
  high: '#fb923c',
  medium: '#fbbf24',
  low: '#38bdf8',
  unknown: '#64748b',
};

export const CATEGORY_LABEL = {
  secret: 'Secret',
  sast: 'SAST',
  dependency: 'Dependency',
  misconfig: 'Config',
  image: 'Container',
};

export const STAGE_LABEL = {
  prepare: 'Repository checkout',
  secrets: 'Secret detection',
  sast: 'Static analysis',
  dependencies: 'Dependency scan',
  misconfig: 'Misconfiguration scan',
  build: 'Container build',
  image: 'Container image scan',
};

export function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function api(path, options) {
  const res = await fetch(path, {
    headers: { 'content-type': 'application/json' },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

export function toast(message, type = 'info') {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.className = `toast show ${type === 'error' ? 'error' : ''}`;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => {
    el.className = 'toast';
  }, 3600);
}

export function timeAgo(iso) {
  if (!iso) return '—';
  const diff = Date.now() - new Date(iso).getTime();
  const s = Math.round(diff / 1000);
  if (s < 60) return 'เมื่อสักครู่';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} นาทีที่แล้ว`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} ชั่วโมงที่แล้ว`;
  const d = Math.round(h / 24);
  return `${d} วันที่แล้ว`;
}

export function fmtDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('th-TH', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export function fmtDuration(ms) {
  if (!ms || ms < 0) return '';
  if (ms < 1000) return `${ms}ms`;
  const s = ms / 1000;
  if (s < 60) return `${s.toFixed(1)}s`;
  const m = Math.floor(s / 60);
  return `${m}m ${Math.round(s % 60)}s`;
}

export function statusBadge(status) {
  const map = {
    queued: ['badge-neutral', 'Queued'],
    running: ['badge-low', 'Running'],
    completed: ['badge-ok', 'Completed'],
    failed: ['badge-critical', 'Failed'],
    cancelled: ['badge-neutral', 'Cancelled'],
  };
  const [cls, label] = map[status] || ['badge-neutral', status];
  return `<span class="badge ${cls}">${label}</span>`;
}

export function sevBadge(sev) {
  return `<span class="badge badge-${sev}">${sev}</span>`;
}

export function sevDot(sev) {
  return `<span class="sev sev-${sev}"><span class="sev-dot"></span>${sev}</span>`;
}

export function scoreColor(score) {
  if (score == null) return 'var(--text-mute)';
  if (score >= 85) return 'var(--ok)';
  if (score >= 70) return 'var(--medium)';
  if (score >= 50) return 'var(--high)';
  return 'var(--critical)';
}

export function scoreRing(score, grade, size = 92) {
  const r = (size - 10) / 2;
  const c = 2 * Math.PI * r;
  const pct = score == null ? 0 : Math.max(0, Math.min(100, score));
  const dash = (pct / 100) * c;
  const color = scoreColor(score);
  return `
  <div class="score-ring">
    <div class="ring-wrap" style="width:${size}px;height:${size}px">
      <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
        <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--panel-2)" stroke-width="8"/>
        <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="8"
          stroke-linecap="round" stroke-dasharray="${dash} ${c}" style="transition:stroke-dasharray .8s ease"/>
      </svg>
      <div class="ring-num" style="color:${color}">${score ?? '—'}</div>
    </div>
    <div class="ring-caption">
      <div class="grade">เกรด <b style="color:${color}">${esc(grade || '-')}</b></div>
      <div class="grade muted">คะแนนความปลอดภัย</div>
    </div>
  </div>`;
}

export function severityBars(stats) {
  const bySev = stats?.bySeverity || {};
  const total = stats?.total || 0;
  return SEV_ORDER.map((sev) => {
    const count = bySev[sev] || 0;
    const pct = total ? Math.max(count > 0 ? 4 : 0, Math.round((count / total) * 100)) : 0;
    return `<div class="bar-row">
      <span class="bl"><span class="sev-dot dot-${sev}" style="width:8px;height:8px;border-radius:50%;background:${SEV_HEX[sev]}"></span>${sev}</span>
      <div class="bar-track"><div class="bar-fill" style="width:${pct}%;background:${SEV_HEX[sev]}"></div></div>
      <span class="bar-count">${count}</span>
    </div>`;
  }).join('');
}
