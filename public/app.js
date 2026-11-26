import {
  api, esc, toast, timeAgo, fmtDate, fmtDuration, statusBadge, sevBadge, sevDot,
  scoreRing, severityBars, SEV_ORDER, SEV_HEX, CATEGORY_LABEL, STAGE_LABEL, scoreColor,
} from './ui.js';

const view = document.getElementById('view');
let cleanup = null;

function setCleanup(fn) {
  if (cleanup) cleanup();
  cleanup = fn || null;
}

function setActiveNav(name) {
  document.querySelectorAll('[data-nav]').forEach((a) => {
    a.classList.toggle('active', a.dataset.nav === name);
  });
}

// ---------------------------------------------------------------- dashboard
async function renderDashboard() {
  setActiveNav('dashboard');
  view.innerHTML = `<div class="page-head"><h1>แดชบอร์ด</h1><p>ภาพรวมความปลอดภัยของทุก repository ที่สแกน</p></div>
    <div class="skeleton" style="height:110px;margin-bottom:18px"></div>
    <div class="skeleton" style="height:280px"></div>`;
  let data;
  try {
    data = await api('/api/dashboard');
  } catch (err) {
    view.innerHTML = errorState(err.message);
    return;
  }
  const { totals, bySeverity, byCategory, avgScore, recent, trend } = data;

  const sevTotal = Object.values(bySeverity).reduce((a, b) => a + b, 0);
  const grade = avgScore == null ? '-' : avgScore >= 95 ? 'A' : avgScore >= 85 ? 'B' : avgScore >= 70 ? 'C' : avgScore >= 50 ? 'D' : 'F';

  view.innerHTML = `
    <div class="page-head">
      <div class="eyebrow">Overview</div>
      <h1>แดชบอร์ดความปลอดภัย</h1>
      <p>ภาพรวมผลการสแกนทุก repository — จาก source code ถึง container image</p>
    </div>

    <div class="stat-grid">
      <div class="stat">
        <div class="label">การสแกนทั้งหมด</div>
        <div class="value">${totals.scans}</div>
        <div class="hint">${totals.completed} สำเร็จ · ${totals.active} กำลังทำงาน</div>
      </div>
      <div class="stat">
        <div class="label">คะแนนเฉลี่ย</div>
        <div class="value" style="color:${scoreColor(avgScore)}">${avgScore ?? '—'}<span style="font-size:15px;color:var(--text-mute)"> ${grade}</span></div>
        <div class="hint">จากทุกการสแกนที่สำเร็จ</div>
      </div>
      <div class="stat">
        <div class="label">ช่องโหว่ระดับวิกฤต</div>
        <div class="value" style="color:var(--critical)">${bySeverity.critical || 0}</div>
        <div class="hint">ต้องแก้ไขก่อน deploy</div>
      </div>
      <div class="stat">
        <div class="label">ข้อพบทั้งหมด</div>
        <div class="value">${sevTotal}</div>
        <div class="hint">${bySeverity.high || 0} high · ${bySeverity.medium || 0} medium</div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card card-pad">
        <div class="section-title">การกระจายตามระดับความรุนแรง</div>
        ${sevTotal === 0 ? `<div class="empty-state" style="padding:34px"><p>ยังไม่มีข้อพบ — เริ่มสแกน repository ของคุณ</p><a class="btn btn-primary btn-sm" href="#/new">สแกนใหม่</a></div>` : severityBars({ bySeverity, total: sevTotal })}
        ${sevTotal > 0 ? `<div class="muted" style="font-size:12px;margin-top:16px">หมวด: ${Object.entries(byCategory).map(([k, v]) => `${esc(CATEGORY_LABEL[k] || k)} ${v}`).join(' · ')}</div>` : ''}
      </div>
      <div class="card card-pad">
        <div class="section-title">แนวโน้มคะแนน</div>
        ${trendChart(trend)}
      </div>
    </div>

    <div class="card card-pad" style="margin-top:18px">
      <div class="section-title">การสแกนล่าสุด <a class="btn btn-ghost btn-sm" href="#/scans">ดูทั้งหมด</a></div>
      ${recent.length === 0 ? `<div class="empty-state" style="padding:40px"><div class="big">🛡️</div><h3>ยังไม่มีการสแกน</h3><p>กรอก URL ของ GitHub หรือ GitLab เพื่อเริ่มตรวจความปลอดภัย</p><a class="btn btn-primary" href="#/new">เริ่มสแกนครั้งแรก</a></div>` : recentTable(recent)}
    </div>
  `;
}

function trendChart(trend) {
  if (!trend || trend.length < 2) {
    return `<div class="empty-state" style="padding:34px;border:none"><p>ต้องมีการสแกนที่สำเร็จอย่างน้อย 2 ครั้งเพื่อแสดงแนวโน้ม</p></div>`;
  }
  const w = 520;
  const h = 150;
  const pad = 18;
  const max = 100;
  const pts = trend.map((t, i) => {
    const x = pad + (i / (trend.length - 1)) * (w - pad * 2);
    const y = pad + (1 - (t.score ?? 0) / max) * (h - pad * 2);
    return { x, y, score: t.score };
  });
  const line = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const area = `${line} L${pts[pts.length - 1].x},${h - pad} L${pts[0].x},${h - pad} Z`;
  const dots = pts.map((p) => `<circle cx="${p.x}" cy="${p.y}" r="3.5" fill="${scoreColor(p.score)}"/>`).join('');
  return `<svg class="trend-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
    <defs><linearGradient id="tg" x1="0" y1="0" x2="0" y2="1">
      <stop stop-color="rgba(56,189,248,.35)"/><stop offset="1" stop-color="rgba(56,189,248,0)"/>
    </linearGradient></defs>
    <path d="${area}" fill="url(#tg)"/>
    <path d="${line}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round"/>
    ${dots}
  </svg>`;
}

function recentTable(scans) {
  return `<table class="table"><thead><tr>
      <th>Repository</th><th>สถานะ</th><th>คะแนน</th><th>ข้อพบ</th><th>เวลา</th>
    </tr></thead><tbody>
    ${scans.map((s) => `<tr style="cursor:pointer" onclick="location.hash='#/scan/${s.id}'">
      <td><div class="repo-cell"><span class="name">${esc(s.owner)}/${esc(s.name)}</span><span class="path">${esc(s.provider)}</span></div></td>
      <td>${statusBadge(s.status)}</td>
      <td><b style="color:${scoreColor(s.score)}">${s.status === 'completed' ? (s.score ?? '—') : '—'}</b> <span class="muted">${s.status === 'completed' ? (s.stats?.grade || '') : ''}</span></td>
      <td>${s.stats?.total ?? '—'}</td>
      <td class="muted">${timeAgo(s.finished_at || s.created_at)}</td>
    </tr>`).join('')}
  </tbody></table>`;
}

// ---------------------------------------------------------------- new scan
function renderNew() {
  setActiveNav('new');
  view.innerHTML = `
    <div class="page-head">
      <div class="eyebrow">New scan</div>
      <h1>สแกน repository ใหม่</h1>
      <p>วาง URL ของ GitHub หรือ GitLab แล้วเลือกความลึกของการตรวจสอบ</p>
    </div>

    <form class="card form-card" id="scan-form">
      <div class="field">
        <label for="repoUrl">Repository URL</label>
        <input id="repoUrl" name="repoUrl" type="url" autocomplete="off" spellcheck="false"
          placeholder="https://github.com/owner/repo หรือ git@gitlab.com:group/repo.git" required>
        <div class="muted" style="font-size:12px;margin-top:7px">รองรับ GitHub และ GitLab (รวม subgroup) — repository ต้องเข้าถึงได้แบบสาธารณะ</div>
      </div>

      <div class="field">
        <label for="ref">Branch / Tag <span class="sub">ไม่บังคับ</span></label>
        <input id="ref" name="ref" type="text" autocomplete="off" spellcheck="false" placeholder="main">
      </div>

      <div class="field">
        <label>ระดับการสแกน</label>
        <div class="mode-grid">
          <label class="mode-option">
            <input type="radio" name="mode" value="quick">
            <div class="mtitle">⚡ เร็ว</div>
            <div class="mdesc">ตรวจ secrets และ static analysis</div>
            <div class="msteps">secrets · SAST</div>
          </label>
          <label class="mode-option">
            <input type="radio" name="mode" value="standard" checked>
            <div class="mtitle">🛡️ มาตรฐาน <span class="tag-rec">แนะนำ</span></div>
            <div class="mdesc">เพิ่ม dependency และ misconfiguration</div>
            <div class="msteps">secrets · SAST · deps · config</div>
          </label>
          <label class="mode-option">
            <input type="radio" name="mode" value="full">
            <div class="mtitle">🐳 เต็มรูปแบบ</div>
            <div class="mdesc">จำลอง build container และสแกน image</div>
            <div class="msteps">ทั้งหมด + build + image scan</div>
          </label>
        </div>
      </div>

      <div class="field">
        <label>บัญชีสำหรับ private repository <span class="sub">เชื่อมต่อครั้งเดียว ใช้ซ้ำได้</span></label>
        <div id="connections-panel" class="connections-panel">
          <div class="skeleton" style="height:62px"></div>
        </div>
        <details class="manual-token">
          <summary>หรือใช้ Personal Access Token ด้วยตัวเอง</summary>
          <div class="token-row" style="margin-top:12px">
            <input id="token" name="token" type="password" autocomplete="off" spellcheck="false"
              placeholder="github_pat_… / glpat-…">
            <button type="button" class="btn btn-sm" id="token-toggle" aria-label="แสดง/ซ่อน token">แสดง</button>
          </div>
          <div class="muted" style="font-size:12px;margin-top:7px;line-height:1.7">
            GitHub: <span class="mono">repo</span> scope · GitLab: <span class="mono">read_repository</span> —
            token จะถูกใช้เฉพาะตอน clone และ<span style="color:var(--ok)">ไม่ถูกบันทึก</span>
          </div>
        </details>
      </div>

      <div class="field" id="docker-fields" style="display:none">
        <label for="dockerfile">Dockerfile <span class="sub">ไม่บังคับ — ปล่อยว่างเพื่อตรวจหาอัตโนมัติ</span></label>
        <input id="dockerfile" name="dockerfile" type="text" autocomplete="off" spellcheck="false" placeholder="Dockerfile">
        <div class="muted" style="font-size:12px;margin-top:7px">ตัวอย่าง path: <span class="mono">Dockerfile</span> หรือ <span class="mono">app/Dockerfile</span></div>
      </div>

      <div class="btn-row" style="margin-top:24px">
        <button class="btn btn-primary" type="submit" id="submit-btn">เริ่มสแกน</button>
        <span class="muted" style="font-size:12.5px">สแกนจะทำงานเบื้องหลัง ดูความคืบหน้าได้ทันที</span>
      </div>
    </form>
  `;

  const form = document.getElementById('scan-form');
  const dockerFields = document.getElementById('docker-fields');
  const tokenInput = document.getElementById('token');
  const tokenToggle = document.getElementById('token-toggle');
  const panel = document.getElementById('connections-panel');

  tokenToggle.addEventListener('click', () => {
    const show = tokenInput.type === 'password';
    tokenInput.type = show ? 'text' : 'password';
    tokenToggle.textContent = show ? 'ซ่อน' : 'แสดง';
  });

  const loadConnections = async () => {
    try {
      const data = await api('/api/connections');
      panel.innerHTML = renderConnections(data);
      panel.querySelectorAll('[data-connect]').forEach((btn) => {
        btn.addEventListener('click', () => {
          window.location.href = `/auth/${btn.dataset.connect}/start`;
        });
      });
      panel.querySelectorAll('[data-disconnect]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          btn.disabled = true;
          try {
            await api(`/api/connections/${btn.dataset.disconnect}`, { method: 'DELETE' });
            toast('ยกเลิกการเชื่อมต่อแล้ว');
            await loadConnections();
          } catch (err) {
            toast(err.message, 'error');
            btn.disabled = false;
          }
        });
      });
    } catch (err) {
      panel.innerHTML = `<div class="muted" style="font-size:12.5px">โหลดสถานะการเชื่อมต่อไม่ได้: ${esc(err.message)}</div>`;
    }
  };

  form.addEventListener('change', (e) => {
    if (e.target.name === 'mode') {
      dockerFields.style.display = e.target.value === 'full' ? '' : 'none';
    }
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('submit-btn');
    btn.disabled = true;
    btn.textContent = 'กำลังเริ่ม…';
    const fd = new FormData(form);
    const token = String(fd.get('token') || '').trim();
    try {
      const { scan } = await api('/api/scans', {
        method: 'POST',
        body: JSON.stringify({
          repoUrl: String(fd.get('repoUrl') || '').trim(),
          ref: String(fd.get('ref') || '').trim() || null,
          mode: fd.get('mode'),
          dockerfile: String(fd.get('dockerfile') || '').trim() || null,
          token: token || undefined,
          private: Boolean(token),
        }),
      });
      tokenInput.value = '';
      toast('เริ่มสแกนแล้ว');
      location.hash = `#/scan/${scan.id}`;
    } catch (err) {
      toast(err.message, 'error');
      btn.disabled = false;
      btn.textContent = 'เริ่มสแกน';
    }
  });

  loadConnections();
}

const PROVIDER_LABEL = { github: 'GitHub', gitlab: 'GitLab' };

function renderConnections(data) {
  const byProvider = {};
  for (const c of data.connections || []) byProvider[c.provider] = c;
  const available = new Set((data.available || []).map((p) => p.id));

  const rows = ['github', 'gitlab'].map((provider) => {
    const conn = byProvider[provider];
    const label = PROVIDER_LABEL[provider];
    const serverHas = data.serverTokens?.[provider];

    if (conn) {
      const avatar = conn.avatarUrl
        ? `<img src="${esc(conn.avatarUrl)}" alt="" width="26" height="26" style="border-radius:50%">`
        : `<span class="conn-avatar-fallback">${esc((conn.displayName || '?').slice(0, 1).toUpperCase())}</span>`;
      return `<div class="conn-row connected">
        <div class="conn-who">${avatar}
          <div>
            <div class="conn-name">${esc(conn.displayName || conn.remoteUser || label)}</div>
            <div class="conn-sub">เชื่อมต่อ ${label} แล้ว · ${esc(conn.remoteUser || '')}</div>
          </div>
        </div>
        <button type="button" class="btn btn-sm btn-ghost" data-disconnect="${provider}">ยกเลิก</button>
      </div>`;
    }

    if (available.has(provider)) {
      return `<div class="conn-row">
        <div class="conn-who">
          <span class="conn-avatar-fallback">${label.slice(0, 1)}</span>
          <div>
            <div class="conn-name">${label}</div>
            <div class="conn-sub">เข้าสู่ระบบเพื่อเข้าถึง private repo</div>
          </div>
        </div>
        <button type="button" class="btn btn-sm" data-connect="${provider}">เชื่อมต่อ</button>
      </div>`;
    }

    return `<div class="conn-row disabled">
      <div class="conn-who">
        <span class="conn-avatar-fallback">${label.slice(0, 1)}</span>
        <div>
          <div class="conn-name">${label}</div>
          <div class="conn-sub">${
            serverHas
              ? 'เซิร์ฟเวอร์ตั้ง token ไว้แล้ว — ใช้ได้ทันที'
              : 'ยังไม่ได้ตั้งค่า OAuth App บนเซิร์ฟเวอร์'
          }</div>
        </div>
      </div>
      ${serverHas ? '<span class="badge badge-ok">พร้อมใช้</span>' : '<span class="badge badge-neutral">ยังไม่เปิด</span>'}
    </div>`;
  }).join('');

  return `<div class="conn-list">${rows}</div>`;
}

// ---------------------------------------------------------------- scan list
async function renderScans() {
  setActiveNav('scans');
  view.innerHTML = `<div class="page-head"><h1>ประวัติการสแกน</h1><p>ทุก repository ที่เคยสแกน</p></div>
    <div class="skeleton" style="height:240px"></div>`;
  let data;
  try {
    data = await api('/api/scans');
  } catch (err) {
    view.innerHTML = errorState(err.message);
    return;
  }
  if (!data.scans.length) {
    view.innerHTML = `<div class="page-head"><h1>ประวัติการสแกน</h1></div>
      <div class="empty-state"><div class="big">📋</div><h3>ยังไม่มีการสแกน</h3>
      <p>เริ่มตรวจความปลอดภัย repository แรกของคุณ</p><a class="btn btn-primary" href="#/new">สแกนใหม่</a></div>`;
    return;
  }
  view.innerHTML = `
    <div class="page-head"><h1>ประวัติการสแกน</h1><p>ทั้งหมด ${data.total} รายการ</p></div>
    <div class="card card-pad">
      <table class="table"><thead><tr>
        <th>Repository</th><th>สถานะ</th><th>โหมด</th><th>คะแนน</th><th>ข้อพบ</th><th>เริ่มเมื่อ</th><th></th>
      </tr></thead><tbody>
      ${data.scans.map((s) => `<tr>
        <td><div class="repo-cell"><span class="name">${esc(s.owner)}/${esc(s.name)}</span>
          <span class="path">${esc(s.provider)}${s.commit_sha ? ' · ' + esc(s.commit_sha.slice(0, 7)) : ''}</span></div></td>
        <td>${statusBadge(s.status)}</td>
        <td><span class="badge badge-neutral">${esc(s.options?.mode || 'standard')}</span></td>
        <td><b style="color:${scoreColor(s.score)}">${s.status === 'completed' ? (s.score ?? '—') : '—'}</b></td>
        <td>${s.stats?.total ?? '—'}</td>
        <td class="muted">${timeAgo(s.created_at)}</td>
        <td style="text-align:right"><a class="btn btn-ghost btn-sm" href="#/scan/${s.id}">เปิด</a></td>
      </tr>`).join('')}
      </tbody></table>
    </div>`;
}

// ---------------------------------------------------------------- scan detail
async function renderScan(id) {
  setActiveNav('scans');
  view.innerHTML = `<div class="skeleton" style="height:120px;margin-bottom:16px"></div>
    <div class="skeleton" style="height:300px"></div>`;

  let scan;
  try {
    scan = (await api(`/api/scans/${id}`)).scan;
  } catch (err) {
    view.innerHTML = errorState(err.message);
    return;
  }

  let findings = [];
  let findingsTotal = 0;
  let filter = { severity: null, category: null };
  const PAGE = 100;
  const logs = [];

  const draw = () => {
    const isActive = scan.status === 'running' || scan.status === 'queued';
    const stats = scan.stats || { bySeverity: {}, total: 0, score: null, grade: '-' };
    view.innerHTML = `
      <div class="scan-head">
        <div class="scan-title">
          <div class="eyebrow" style="color:var(--accent);font-size:11px;letter-spacing:.1em;text-transform:uppercase">${esc(scan.provider)} scan</div>
          <h1>${esc(scan.owner)}/${esc(scan.name)}</h1>
          <div class="meta">
            ${statusBadge(scan.status)}
            <span>${esc(scan.options?.mode || 'standard')} mode</span>
            ${scan.commit_sha ? `<span>commit <code>${esc(scan.commit_sha.slice(0, 10))}</code></span>` : ''}
            ${scan.ref ? `<span>ref <code>${esc(scan.ref)}</code></span>` : ''}
            <a href="${esc(scan.repo_url)}" target="_blank" rel="noreferrer" style="color:var(--accent)">เปิด repository ↗</a>
          </div>
        </div>
        <div class="btn-row">
          ${isActive ? `<button class="btn btn-danger btn-sm" id="cancel-btn">ยกเลิก</button>` : ''}
          ${scan.status === 'completed' ? `
            <a class="btn btn-sm" href="/api/scans/${scan.id}/report?format=html" target="_blank">รายงาน HTML</a>
            <a class="btn btn-sm" href="/api/scans/${scan.id}/report?format=md">Markdown</a>
            <a class="btn btn-sm" href="/api/scans/${scan.id}/report?format=json">JSON</a>
          ` : ''}
        </div>
      </div>

      ${isActive ? `<div class="progress-rail"><div class="progress-fill" style="width:${scan.progress || 0}%"></div></div>` : ''}
      ${scan.status === 'failed' && scan.error ? `<div class="card card-pad" style="border-color:rgba(244,63,94,.35);margin-bottom:18px;color:#fda4b4">เกิดข้อผิดพลาด: ${esc(scan.error)}</div>` : ''}

      <div class="grid-2" style="align-items:start">
        <div class="card card-pad">
          <div class="section-title">คะแนนและภาพรวม</div>
          ${stats.total > 0 || scan.status === 'completed' ? scoreRing(stats.score, stats.grade) : '<div class="muted" style="font-size:13px;padding:30px 0">รอผลการสแกน…</div>'}
          <div style="margin-top:20px">${severityBars(stats)}</div>
        </div>
        <div class="card card-pad">
          <div class="section-title">ไปป์ไลน์การสแกน</div>
          <div class="stage-list">${stageList(scan.stages)}</div>
        </div>
      </div>

      ${findingsSection(findings, findingsTotal, stats, scan.status, filter)}

      <div class="card card-pad" style="margin-top:18px">
        <div class="section-title">Log <span class="muted" style="font-size:12px;font-weight:400">${logs.length} บรรทัด</span></div>
        <div class="log-console" id="log-console">${renderLogs(logs)}</div>
      </div>
    `;
    bindDetailEvents();
  };

  const bindDetailEvents = () => {
    document.getElementById('cancel-btn')?.addEventListener('click', async () => {
      try {
        await api(`/api/scans/${id}/cancel`, { method: 'POST' });
        toast('ยกเลิกการสแกนแล้ว');
      } catch (err) {
        toast(err.message, 'error');
      }
    });
    document.querySelectorAll('.chip[data-sev]').forEach((chip) => {
      chip.addEventListener('click', async () => {
        const v = chip.dataset.sev;
        filter.severity = v === 'all' ? null : v;
        await loadFindings(0, true);
      });
    });
    document.querySelectorAll('.chip[data-cat]').forEach((chip) => {
      chip.addEventListener('click', async () => {
        const v = chip.dataset.cat;
        filter.category = v === 'all' ? null : v;
        await loadFindings(0, true);
      });
    });
    document.getElementById('load-more')?.addEventListener('click', () => {
      loadFindings(findings.length, false);
    });
    const logEl = document.getElementById('log-console');
    if (logEl) logEl.scrollTop = logEl.scrollHeight;
  };

  draw();

  const loadFindings = async (offset = 0, reset = false) => {
    try {
      const qs = new URLSearchParams({ limit: String(PAGE), offset: String(offset) });
      if (filter.severity) qs.set('severity', filter.severity);
      if (filter.category) qs.set('category', filter.category);
      const res = await api(`/api/scans/${id}/findings?${qs}`);
      findings = reset ? res.findings : findings.concat(res.findings);
      findingsTotal = res.total;
      if (res.stats) scan.stats = res.stats;
      draw();
    } catch {
      /* ignore */
    }
  };

  // Load events already recorded (in case page loaded mid-scan).
  try {
    const ev = await api(`/api/scans/${id}/events`);
    let lastId = 0;
    for (const e of ev.events) {
      logs.push(e);
      lastId = Math.max(lastId, e.id);
    }
    await loadFindings(0, true);
    if (scan.status === 'running' || scan.status === 'queued') {
      const es = new EventSource(`/api/scans/${id}/stream`);
      es.onmessage = async (msg) => {
        const evt = JSON.parse(msg.data);
        if (evt.type === 'snapshot') {
          scan = evt.scan;
          return;
        }
        if (evt.type === 'log' || evt.type === 'stage') {
          logs.push({ level: evt.level || 'info', message: evt.message || stageMessage(evt), stage: evt.stage });
        }
        if (evt.type === 'stage' || evt.type === 'status') {
          try {
            scan = (await api(`/api/scans/${id}`)).scan;
          } catch { /* ignore */ }
          loadFindings(0, true);
        }
        if (evt.type === 'status' && (evt.status === 'completed' || evt.status === 'failed' || evt.status === 'cancelled')) {
          es.close();
          await loadFindings(0, true);
          toast(evt.status === 'completed' ? 'สแกนเสร็จสิ้น' : 'การสแกนสิ้นสุดลง', evt.status === 'completed' ? 'info' : 'error');
          return;
        }
        draw();
      };
      es.onerror = () => es.close();
      setCleanup(() => es.close());
    }
  } catch {
    /* ignore */
  }
}

function stageMessage(evt) {
  const label = STAGE_LABEL[evt.stage] || evt.stage;
  return `${label}: ${evt.status}`;
}

function stageList(stages) {
  if (!stages?.length) return '';
  return stages.map((s) => {
    const running = s.status === 'running';
    const icon = running
      ? '<span class="spinner"></span>'
      : s.status === 'completed' ? '✓' : s.status === 'failed' ? '✕' : s.status === 'skipped' ? '–' : '•';
    return `<div class="stage-item ${s.status}">
      <div class="stage-icon">${icon}</div>
      <div class="stage-info">
        <div class="slabel">${esc(STAGE_LABEL[s.key] || s.key)}</div>
        ${s.detail ? `<div class="sdetail" title="${esc(s.detail)}">${esc(s.detail)}</div>` : ''}
      </div>
      <div class="stage-dur">${s.duration_ms ? fmtDuration(s.duration_ms) : ''}</div>
    </div>`;
  }).join('');
}

function renderLogs(logs) {
  if (!logs.length) return '<span class="empty">ยังไม่มี log…</span>';
  return logs.slice(-400).map((l) => {
    const time = l.ts ? new Date(l.ts).toLocaleTimeString('th-TH') : '';
    const cls = l.level === 'error' ? 'ln-error' : 'ln-info';
    return `<div class="${cls}"><span class="ln-time">${time}</span>${esc(l.message)}</div>`;
  }).join('');
}

function findingsSection(findings, total, stats, status, filter) {
  const bySev = stats.bySeverity || {};
  const cats = stats.byCategory || {};

  const sevChips = `<button class="chip ${!filter.severity ? 'active' : ''}" data-sev="all">ทั้งหมด <span class="n">${stats.total ?? 0}</span></button>` +
    SEV_ORDER.map((s) => `<button class="chip ${filter.severity === s ? 'active' : ''}" data-sev="${s}">${s} <span class="n">${bySev[s] || 0}</span></button>`).join('');

  const catChips = Object.keys(cats).length
    ? `<button class="chip ${!filter.category ? 'active' : ''}" data-cat="all">ทุกหมวด</button>` +
      Object.entries(cats).map(([c, n]) => `<button class="chip ${filter.category === c ? 'active' : ''}" data-cat="${c}">${esc(CATEGORY_LABEL[c] || c)} <span class="n">${n}</span></button>`).join('')
    : '';

  const shown = findings.length;
  const more = total > shown;
  const scanning = status === 'running' || status === 'queued';

  return `<div class="card card-pad" style="margin-top:18px">
    <div class="section-title">ข้อพบ (Findings) <span class="muted" style="font-size:12px;font-weight:400">แสดง ${shown} จาก ${total} รายการ</span></div>
    <div class="filters">${sevChips}</div>
    ${catChips ? `<div class="filters">${catChips}</div>` : ''}
    ${total === 0
      ? `<div class="empty-state" style="border:none"><div class="big">${scanning ? '⏳' : '✅'}</div><h3>${scanning ? 'กำลังสแกน…' : 'ไม่พบช่องโหว่'}</h3><p>${scanning ? 'ผลจะแสดงที่นี่เมื่อการสแกนเสร็จสิ้น' : 'ยอดเยี่ยม — ไม่มีข้อพบในเกณฑ์ที่เลือก'}</p></div>`
      : shown === 0
        ? `<div class="empty-state" style="border:none"><p>ไม่มีข้อพบที่ตรงกับตัวกรอง</p></div>`
        : findings.map(findingCard).join('') + (more
          ? `<div style="text-align:center;margin-top:16px"><button class="btn btn-sm" id="load-more">โหลดเพิ่ม (อีก ${total - shown} รายการ)</button></div>`
          : '')}
  </div>`;
}

function findingCard(f) {
  const loc = f.file ? `${f.file}${f.line ? ':' + f.line : ''}` : '';
  return `<div class="finding sev-${f.severity}">
    <div class="f-top">
      ${sevBadge(f.severity)}
      <span class="f-cat">${esc(CATEGORY_LABEL[f.category] || f.category)}</span>
      <span class="f-title">${esc(f.title)}</span>
    </div>
    ${loc ? `<div class="f-loc">${esc(loc)}</div>` : f.resource ? `<div class="f-loc">${esc(f.resource)}</div>` : ''}
    ${f.description ? `<div class="f-desc">${esc(f.description).replace(/\n/g, '<br>')}</div>` : ''}
    <div class="f-meta">
      ${f.rule_id && f.rule_id !== f.cve ? `<span>rule <code>${esc(f.rule_id)}</code></span>` : ''}
      ${f.cve ? `<span>CVE <code>${esc(f.cve)}</code></span>` : ''}
      ${f.package_name ? `<span>${esc(f.package_name)} ${esc(f.installed_version || '')}</span>` : ''}
      ${f.fixed_version ? `<span>แก้ใน <code>${esc(f.fixed_version)}</code></span>` : ''}
      ${f.url ? `<a href="${esc(f.url)}" target="_blank" rel="noreferrer noopener">อ้างอิง ↗</a>` : ''}
    </div>
  </div>`;
}

function errorState(message) {
  return `<div class="empty-state"><div class="big">⚠️</div><h3>เกิดข้อผิดพลาด</h3><p>${esc(message)}</p><a class="btn" href="#/dashboard">กลับแดชบอร์ด</a></div>`;
}

// ---------------------------------------------------------------- engine badge
async function refreshEngineBadge() {
  const badge = document.getElementById('engine-badge');
  if (!badge) return;
  try {
    const h = await api('/api/health');
    const d = h.docker;
    badge.className = `engine-badge ${d.ok ? 'ok' : 'bad'}`;
    badge.querySelector('.engine-text').innerHTML = d.ok
      ? `Docker <code>${esc(d.version)}</code>`
      : 'Docker ไม่พร้อมใช้งาน';
    badge.title = d.ok ? `เชื่อมต่อ ${d.host}` : d.error || 'ไม่พร้อมใช้งาน';
  } catch {
    badge.className = 'engine-badge bad';
    badge.querySelector('.engine-text').textContent = 'เซิร์ฟเวอร์ไม่ตอบสนอง';
  }
}

// ---------------------------------------------------------------- router
function route() {
  // The OAuth callback redirects to `/#/new?connected=github`, so surface a
  // confirmation once and then drop the parameter from the URL.
  const query = location.hash.includes('?') ? location.hash.slice(location.hash.indexOf('?') + 1) : '';
  const hash = location.hash.split('?')[0] || '#/dashboard';
  if (query) {
    const params = new URLSearchParams(query);
    const connected = params.get('connected');
    if (connected) {
      toast(`เชื่อมต่อ ${PROVIDER_LABEL[connected] || connected} สำเร็จ`);
      history.replaceState(null, '', `${location.pathname}${hash}`);
    }
  }
  const parts = hash.slice(2).split('/');
  if (parts[0] === 'dashboard' || hash === '#/' || hash === '') return renderDashboard();
  if (parts[0] === 'new') return renderNew();
  if (parts[0] === 'scans') return renderScans();
  if (parts[0] === 'scan' && parts[1]) return renderScan(parts[1]);
  return renderDashboard();
}

window.addEventListener('hashchange', () => {
  window.scrollTo(0, 0);
  route();
});

refreshEngineBadge();
setInterval(refreshEngineBadge, 30000);
route();
