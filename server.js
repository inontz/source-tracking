import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config, STAGES, STAGE_LABELS } from './lib/config.js';
import { parseRepoUrl, isValidRef, InvalidRepoError } from './lib/repo.js';
import {
  createScan, getScan, listScans, countScans, getFindings, countFindings, getAllFindings,
  getEvents, deleteScan, dashboardStats,
} from './lib/store.js';
import { summarize } from './lib/severity.js';
import { enqueue, cancel, queueDepth } from './lib/pipeline.js';
import { subscribe } from './lib/bus.js';
import { dockerHealth } from './lib/docker.js';
import { validateToken, storeScanToken } from './lib/auth.js';
import {
  configuredProviders, isProviderConfigured, buildAuthorizeUrl, exchangeCode,
  fetchRemoteUser, pkceVerifier, providerConfig,
} from './lib/oauth.js';
import {
  createSession, getSession, deleteSession, setSessionOAuth, clearSessionOAuth,
  upsertConnection, linkSessionConnection, listSessionConnections,
  unlinkSessionConnection, unlinkAllForSession, getSessionConnection, purgeExpiredSessions,
} from './lib/connections.js';
import { safeEqual } from './lib/crypto.js';
import { renderReportHtml } from './lib/report.js';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function json(res, status, body) {
  const data = JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  });
  res.end(data);
}

function readBody(req, limit = 1024 * 100) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function serveStatic(req, res, urlPath) {
  const safePath = path.normalize(urlPath).replace(/^(\.\.[/\\])+/, '');
  let filePath = path.join(config.publicDir, safePath);
  if (!filePath.startsWith(config.publicDir)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  if (urlPath === '/' || urlPath === '') filePath = path.join(config.publicDir, 'index.html');
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      // SPA fallback
      const indexPath = path.join(config.publicDir, 'index.html');
      fs.readFile(indexPath, (e, data) => {
        if (e) {
          res.writeHead(404);
          res.end('Not found');
          return;
        }
        res.writeHead(200, { 'content-type': MIME['.html'] });
        res.end(data);
      });
      return;
    }
    const ext = path.extname(filePath);
    res.writeHead(200, {
      'content-type': MIME[ext] || 'application/octet-stream',
      'cache-control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
    });
    fs.createReadStream(filePath).pipe(res);
  });
}

function sse(res) {
  res.writeHead(200, {
    'content-type': 'text/event-stream',
    'cache-control': 'no-cache, no-transform',
    connection: 'keep-alive',
    'x-accel-buffering': 'no',
  });
  res.write(': connected\n\n');
  const keepAlive = setInterval(() => res.write(': ping\n\n'), 15000);
  return () => {
    clearInterval(keepAlive);
    res.end();
  };
}

// ---------------------------------------------------------------- sessions
function parseCookies(req) {
  const header = req.headers.cookie;
  if (!header) return {};
  const out = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(value);
  }
  return out;
}

function isSecureRequest(req) {
  return req.headers['x-forwarded-proto'] === 'https' || Boolean(req.socket.encrypted);
}

function setSessionCookie(req, res, sessionId) {
  const maxAge = Math.floor(config.sessionTtlMs / 1000);
  const flags = [
    `${config.cookieName}=${encodeURIComponent(sessionId)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAge}`,
  ];
  if (isSecureRequest(req)) flags.push('Secure');
  res.setHeader('set-cookie', flags.join('; '));
}

function clearSessionCookie(req, res) {
  const flags = [`${config.cookieName}=`, 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0'];
  if (isSecureRequest(req)) flags.push('Secure');
  res.setHeader('set-cookie', flags.join('; '));
}

/**
 * Resolve (or lazily create) the visitor's session. Creating a session only
 * when it is actually needed keeps read-only browsing cookie-free.
 */
function currentSession(req, res, { create = false } = {}) {
  const id = parseCookies(req)[config.cookieName];
  const existing = getSession(id);
  if (existing) return existing;
  if (!create) return null;
  const sessionId = createSession();
  setSessionCookie(req, res, sessionId);
  return { id: sessionId };
}

function redirect(res, location, status = 302) {
  res.writeHead(status, { location, 'cache-control': 'no-store' });
  res.end();
}

function html(res, status, body) {
  res.writeHead(status, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
  res.end(body);
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function oauthMessage(title, detail, backHref) {
  return `<!doctype html>
<html lang="th"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>
  body { margin:0; min-height:100vh; display:grid; place-items:center; background:#0a0e17; color:#e7eefc;
    font:15px/1.6 ui-sans-serif, system-ui, -apple-system, "Segoe UI", "Noto Sans Thai", sans-serif; }
  .box { max-width:460px; padding:32px; border:1px solid #1f2b40; border-radius:14px;
    background:linear-gradient(180deg,#131a29,#0f1420); }
  h1 { margin:0 0 10px; font-size:19px; }
  p { margin:0 0 20px; color:#93a3bd; font-size:14px; }
  a { display:inline-block; padding:10px 18px; border-radius:10px; background:#38bdf8; color:#071322;
    font-weight:700; text-decoration:none; font-size:14px; }
</style></head>
<body><div class="box">
  <h1>${escapeHtml(title)}</h1>
  <p>${escapeHtml(detail)}</p>
  <a href="${escapeHtml(backHref)}">กลับไปหน้าสแกน</a>
</div></body></html>`;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = decodeURIComponent(url.pathname);
  const method = req.method || 'GET';

  try {
    // ---------------- OAuth ----------------
    const authStart = pathname.match(/^\/auth\/(github|gitlab)\/start$/);
    if (authStart && method === 'GET') {
      const provider = authStart[1];
      if (!isProviderConfigured(provider)) {
        return html(res, 400, oauthMessage(
          'ยังไม่ได้ตั้งค่า OAuth App',
          `ต้องลงทะเบียน OAuth App กับ ${providerConfig(provider).label} ก่อน แล้วตั้ง ` +
          `GITHUB_CLIENT_ID/SECRET หรือ GITLAB_CLIENT_ID/SECRET ใน environment`,
          '/#/new',
        ));
      }
      const session = currentSession(req, res, { create: true });
      const state = pkceVerifier();
      const verifier = providerConfig(provider).usePkce ? pkceVerifier() : null;
      setSessionOAuth(session.id, { state, provider, verifier });
      return redirect(res, buildAuthorizeUrl(req, provider, state, verifier));
    }

    const authCallback = pathname.match(/^\/auth\/(github|gitlab)\/callback$/);
    if (authCallback && method === 'GET') {
      const provider = authCallback[1];
      const session = currentSession(req, res);
      const params = url.searchParams;

      if (params.get('error')) {
        return html(res, 400, oauthMessage(
          'การเชื่อมต่อถูกยกเลิก',
          params.get('error_description') || params.get('error'),
          '/#/new',
        ));
      }
      if (!session || !session.oauth_state) {
        return html(res, 400, oauthMessage(
          'เซสชันหมดอายุ',
          'ลิงก์ยืนยันใช้ได้ครั้งเดียวและมีอายุจำกัด กรุณากลับไปกดเชื่อมต่อใหม่',
          '/#/new',
        ));
      }
      // CSRF: the state in the URL must match the one we stored for this session.
      if (!safeEqual(params.get('state') || '', session.oauth_state) || session.oauth_provider !== provider) {
        clearSessionOAuth(session.id);
        return html(res, 400, oauthMessage(
          'คำขอไม่ถูกต้อง (state mismatch)',
          'ค่า state ไม่ตรงกับที่บันทึกไว้ อาจเป็นลิงก์เก่าหรือถูกปลอมแปลง กรุณาเริ่มเชื่อมต่อใหม่',
          '/#/new',
        ));
      }

      const code = params.get('code');
      clearSessionOAuth(session.id);
      if (!code) {
        return html(res, 400, oauthMessage('ไม่ได้รับ authorization code', 'กรุณาลองเชื่อมต่อใหม่', '/#/new'));
      }

      try {
        const token = await exchangeCode(req, provider, code, session.oauth_verifier);
        const user = await fetchRemoteUser(provider, token.accessToken);
        const connectionId = upsertConnection({ provider, token, user });
        linkSessionConnection(session.id, provider, connectionId);
        return redirect(res, `/#/new?connected=${provider}`);
      } catch (err) {
        return html(res, 400, oauthMessage(
          'เชื่อมต่อไม่สำเร็จ',
          err.message || 'ไม่สามารถแลก token ได้',
          '/#/new',
        ));
      }
    }

    // ---------------- API ----------------
    if (pathname === '/api/health' && method === 'GET') {
      const docker = await dockerHealth();
      return json(res, 200, {
        ok: true,
        docker,
        queue: queueDepth(),
        stages: STAGES.map((key) => ({ key, label: STAGE_LABELS[key] })),
        auth: {
          github: Boolean(config.githubToken),
          gitlab: Boolean(config.gitlabToken),
        },
        oauth: {
          enabled: configuredProviders(),
          // Which providers have an app registered, so the UI can hide buttons.
          all: ['github', 'gitlab'],
        },
        version: '1.0.0',
      });
    }

    // ---------------- connections inbox ----------------
    if (pathname === '/api/connections' && method === 'GET') {
      const session = currentSession(req, res);
      const connections = listSessionConnections(session?.id).map((c) => ({
        provider: c.provider,
        remoteUser: c.remoteUser,
        displayName: c.displayName,
        avatarUrl: c.avatarUrl,
        scope: c.scope,
        expiresAt: c.expiresAt,
      }));
      return json(res, 200, {
        connections,
        available: configuredProviders(),
        serverTokens: { github: Boolean(config.githubToken), gitlab: Boolean(config.gitlabToken) },
      });
    }

    const connDelete = pathname.match(/^\/api\/connections\/(github|gitlab)$/);
    if (connDelete && method === 'DELETE') {
      const session = currentSession(req, res);
      if (session) unlinkSessionConnection(session.id, connDelete[1]);
      return json(res, 200, { ok: true });
    }

    if (pathname === '/api/logout' && method === 'POST') {
      const session = currentSession(req, res);
      if (session) {
        unlinkAllForSession(session.id);
        deleteSession(session.id);
      }
      clearSessionCookie(req, res);
      return json(res, 200, { ok: true });
    }

    if (pathname === '/api/dashboard' && method === 'GET') {
      return json(res, 200, dashboardStats());
    }

    if (pathname === '/api/scans' && method === 'GET') {
      const limit = Math.min(100, Number(url.searchParams.get('limit')) || 50);
      const offset = Number(url.searchParams.get('offset')) || 0;
      return json(res, 200, { scans: listScans({ limit, offset }), total: countScans() });
    }

    if (pathname === '/api/scans' && method === 'POST') {
      const body = await readBody(req);
      let repo;
      try {
        repo = parseRepoUrl(body.repoUrl);
      } catch (err) {
        if (err instanceof InvalidRepoError) return json(res, 400, { error: err.message });
        throw err;
      }
      if (body.ref && !isValidRef(body.ref)) {
        return json(res, 400, { error: 'Invalid branch or ref name.' });
      }
      const tokenError = body.token !== undefined ? validateToken(body.token) : null;
      if (tokenError) return json(res, 400, { error: tokenError });
      const token = typeof body.token === 'string' && body.token.trim() ? body.token.trim() : null;

      const mode = ['quick', 'standard', 'full'].includes(body.mode) ? body.mode : 'standard';
      const options = {
        mode,
        dockerfile: typeof body.dockerfile === 'string' ? body.dockerfile.slice(0, 300) : null,
        buildContext: typeof body.buildContext === 'string' ? body.buildContext.slice(0, 300) : null,
      };
      const session = currentSession(req, res);
      const hasOAuth = session ? Boolean(getSessionConnection(session.id, repo.provider)) : false;
      const scan = createScan({
        repo,
        ref: body.ref,
        options,
        needsToken: Boolean(token) || hasOAuth || Boolean(repo.provider === 'gitlab' ? config.gitlabToken : config.githubToken) || body.private === true,
        sessionId: session?.id || null,
      });
      // The token is held in memory until the clone finishes; it is never persisted.
      storeScanToken(scan.id, token);
      enqueue(scan.id);
      return json(res, 201, { scan: getScan(scan.id) });
    }

    const scanMatch = pathname.match(/^\/api\/scans\/([a-f0-9-]+)(\/[a-z]+)?$/);
    if (scanMatch) {
      const id = scanMatch[1];
      const sub = scanMatch[2];

      if (!sub && method === 'GET') {
        const scan = getScan(id);
        if (!scan) return json(res, 404, { error: 'Scan not found' });
        return json(res, 200, { scan });
      }
      if (!sub && method === 'DELETE') {
        const scan = getScan(id);
        if (!scan) return json(res, 404, { error: 'Scan not found' });
        cancel(id);
        deleteScan(id);
        return json(res, 200, { ok: true });
      }
      if (sub === '/cancel' && method === 'POST') {
        cancel(id);
        return json(res, 200, { ok: true });
      }
      if (sub === '/findings' && method === 'GET') {
        const scan = getScan(id);
        if (!scan) return json(res, 404, { error: 'Scan not found' });
        const severity = url.searchParams.get('severity') || undefined;
        const category = url.searchParams.get('category') || undefined;
        const findings = getFindings(id, {
          severity,
          category,
          limit: Math.min(500, Number(url.searchParams.get('limit')) || 100),
          offset: Number(url.searchParams.get('offset')) || 0,
        });
        const total = countFindings(id, { severity, category });
        // While a scan is still running the stored stats lag behind; compute
        // live numbers so the UI never shows zero counts next to real findings.
        const liveStats = scan.status === 'running' || scan.status === 'queued'
          ? summarize(getAllFindings(id))
          : scan.stats;
        return json(res, 200, { findings, total, stats: liveStats });
      }
      if (sub === '/events' && method === 'GET') {
        const after = Number(url.searchParams.get('after')) || 0;
        return json(res, 200, { events: getEvents(id, after) });
      }
      if (sub === '/stream' && method === 'GET') {
        const scan = getScan(id);
        if (!scan) return json(res, 404, { error: 'Scan not found' });
        const close = sse(res);
        // Send a snapshot first so a late subscriber is never out of sync.
        res.write(`data: ${JSON.stringify({ type: 'snapshot', scan })}\n\n`);
        const unsub = subscribe(id, (event) => {
          res.write(`data: ${JSON.stringify(event)}\n\n`);
        });
        req.on('close', () => {
          unsub();
          close();
        });
        return;
      }
      if (sub === '/report' && method === 'GET') {
        const scan = getScan(id);
        if (!scan) return json(res, 404, { error: 'Scan not found' });
        const findings = getFindings(id, { limit: 100000 });
        const format = url.searchParams.get('format') || 'html';
        if (format === 'json') {
          res.writeHead(200, {
            'content-type': 'application/json; charset=utf-8',
            'content-disposition': `attachment; filename="scan-${id.slice(0, 8)}.json"`,
          });
          return res.end(JSON.stringify({ scan, findings }, null, 2));
        }
        if (format === 'markdown' || format === 'md') {
          res.writeHead(200, {
            'content-type': 'text/markdown; charset=utf-8',
            'content-disposition': `attachment; filename="scan-${id.slice(0, 8)}.md"`,
          });
          return res.end(renderMarkdown(scan, findings));
        }
        const html = renderReportHtml(scan, findings);
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        return res.end(html);
      }
    }

    if (pathname === '/api/dockerfiles' && method === 'POST') {
      const body = await readBody(req);
      let repo;
      try {
        repo = parseRepoUrl(body.repoUrl);
      } catch (err) {
        if (err instanceof InvalidRepoError) return json(res, 400, { error: err.message });
        throw err;
      }
      return json(res, 200, { dockerfiles: [] });
    }

    if (pathname.startsWith('/api/')) {
      return json(res, 404, { error: 'Not found' });
    }

    // ---------------- static ----------------
    return serveStatic(req, res, pathname);
  } catch (err) {
    console.error('request error:', err);
    if (!res.headersSent) json(res, 500, { error: err.message || 'Internal error' });
    else res.end();
  }
});

function renderMarkdown(scan, findings) {
  const stats = scan.stats || { bySeverity: {}, total: 0, score: null, grade: '-' };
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
    ...['critical', 'high', 'medium', 'low', 'unknown'].map(
      (s) => `| ${s} | ${stats.bySeverity?.[s] ?? 0} |`,
    ),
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

server.listen(config.port, config.host, () => {
  console.log(`source-tracking listening on http://localhost:${config.port}`);
  console.log(`remote docker host: ${config.dockerHost}`);

  const oauth = configuredProviders();
  console.log(oauth.length
    ? `oauth apps: ${oauth.map((p) => p.label).join(', ')}`
    : 'oauth apps: none configured (set GITHUB_CLIENT_ID/SECRET or GITLAB_CLIENT_ID/SECRET)');

  purgeExpiredSessions();
  const purge = setInterval(purgeExpiredSessions, 6 * 60 * 60 * 1000);
  purge.unref();

  dockerHealth().then((h) => {
    console.log(h.ok ? `docker engine OK (v${h.version})` : `docker engine UNAVAILABLE: ${h.error}`);
  });
});
