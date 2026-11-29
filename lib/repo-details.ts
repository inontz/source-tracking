import fs from 'node:fs';
import path from 'node:path';

/**
 * Summarises what a repository actually is: its languages, the runtime
 * versions it asks for, and the build tooling it uses. Everything is read from
 * files inside the checkout, so it works for any public or private repo without
 * talking to the provider API.
 */
export type LanguageInfo = {
  name: string;
  /** Share of source files, 0–100. */
  percent: number;
  /** Files counted for this language. */
  files: number;
};

export type ToolchainInfo = {
  name: string;
  version: string | null;
  /** Where the version came from, e.g. "package.json > engines.node". */
  source?: string;
};

export type RepoDetails = {
  languages: LanguageInfo[];
  /** Declared runtime / platform versions, e.g. node 22, python 3.11. */
  runtimes: ToolchainInfo[];
  /** Frameworks and build tools, e.g. next 15.5.29, docker. */
  tooling: ToolchainInfo[];
  /** Manifests found, for context in the UI. */
  manifests: string[];
  totals: { files: number; sizeBytes: number; directDependencies: number };
};

const EXT_LANGUAGE: Record<string, string> = {
  '.ts': 'TypeScript', '.tsx': 'TypeScript',
  '.js': 'JavaScript', '.jsx': 'JavaScript', '.mjs': 'JavaScript', '.cjs': 'JavaScript',
  '.py': 'Python', '.pyi': 'Python',
  '.go': 'Go',
  '.rs': 'Rust',
  '.java': 'Java', '.kt': 'Kotlin', '.kts': 'Kotlin', '.scala': 'Scala',
  '.rb': 'Ruby',
  '.php': 'PHP',
  '.cs': 'C#',
  '.c': 'C', '.h': 'C',
  '.cc': 'C++', '.cpp': 'C++', '.cxx': 'C++', '.hpp': 'C++',
  '.swift': 'Swift',
  '.dart': 'Dart',
  '.ex': 'Elixir', '.exs': 'Elixir',
  '.lua': 'Lua',
  '.sh': 'Shell', '.bash': 'Shell',
  '.sql': 'SQL',
  '.vue': 'Vue', '.svelte': 'Svelte',
  '.html': 'HTML', '.css': 'CSS', '.scss': 'CSS',
  '.md': 'Markdown',
  '.yml': 'YAML', '.yaml': 'YAML',
  '.json': 'JSON',
  '.tf': 'Terraform',
};

const SKIP_DIRS = new Set([
  '.git', 'node_modules', 'vendor', 'dist', 'build', '.venv', 'venv',
  '__pycache__', 'target', '.next', '.nuxt', 'coverage', '.cache', 'bower_components',
]);

const MAX_FILES = 20000;
const MAX_BYTES = 64 * 1024 * 1024;

function walk(root: string): { files: Map<string, number> } {
  const byExt = new Map<string, number>();
  const stack = [root];
  let seen = 0;
  let bytes = 0;

  while (stack.length && seen < MAX_FILES && bytes < MAX_BYTES) {
    const dir = stack.pop() as string;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name)) stack.push(full);
        continue;
      }
      if (!entry.isFile()) continue;
      seen += 1;
      const ext = path.extname(entry.name).toLowerCase();
      byExt.set(ext, (byExt.get(ext) || 0) + 1);
      try {
        bytes += fs.statSync(full).size;
      } catch {
        /* ignore */
      }
    }
  }
  return { files: byExt };
}

function readText(root: string, rel: string): string | null {
  try {
    return fs.readFileSync(path.join(root, rel), 'utf8');
  } catch {
    return null;
  }
}

function readJson(root: string, rel: string): any {
  const text = readText(root, rel);
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function exists(root: string, rel: string): boolean {
  try {
    return fs.statSync(path.join(root, rel)).isFile();
  } catch {
    return false;
  }
}

/** Pull `X.Y` out of version strings like ">=3.11,<4" or "^22.0.0". */
function cleanVersion(value: unknown): string | null {
  if (value == null) return null;
  const m = String(value).match(/\d+(?:\.\d+){0,2}/);
  return m ? m[0] : null;
}

function detectLanguages(root: string, byExt: Map<string, number>): LanguageInfo[] {
  const counts = new Map<string, number>();
  for (const [ext, n] of byExt) {
    const lang = EXT_LANGUAGE[ext];
    if (!lang) continue;
    // Docs and config files say little about what the project is built with.
    if (lang === 'Markdown' || lang === 'JSON' || lang === 'YAML' || lang === 'HTML' || lang === 'CSS') continue;
    counts.set(lang, (counts.get(lang) || 0) + n);
  }

  // Dockerfiles have no extension but are a strong signal.
  if (exists(root, 'Dockerfile') || exists(root, 'docker-compose.yml')) {
    counts.set('Docker', (counts.get('Docker') || 0) + 2);
  }

  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  if (!total) return [];

  return [...counts.entries()]
    .map(([name, files]) => ({ name, files, percent: Math.round((files / total) * 100) }))
    .sort((a, b) => b.files - a.files)
    .slice(0, 6);
}

function detectFromPackageJson(root: string, manifests: string[], runtimes: ToolchainInfo[], tooling: ToolchainInfo[]) {
  const pkg = readJson(root, 'package.json');
  if (!pkg) return 0;

  manifests.push('package.json');

  const engines = pkg.engines || {};
  for (const key of ['node', 'npm', 'pnpm', 'yarn', 'bun']) {
    const v = cleanVersion(engines[key]);
    if (v) runtimes.push({ name: key, version: v, source: 'package.json engines' });
  }

  const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
  const notable = [
    'next', 'react', 'react-dom', 'vue', 'svelte', 'nuxt', 'express', 'fastify',
    'vite', 'webpack', 'tailwindcss', 'typescript', '@nestjs/core', 'prisma',
  ];
  for (const name of notable) {
    if (!deps[name]) continue;
    tooling.push({
      name,
      version: cleanVersion(deps[name]),
      source: 'package.json',
    });
  }

  if (pkg.packageManager) {
    const pm = String(pkg.packageManager).split('@')[0];
    const ver = cleanVersion(String(pkg.packageManager).split('@')[1]);
    tooling.push({ name: pm, version: ver, source: 'package.json packageManager' });
  }

  return Object.keys(pkg.dependencies || {}).length;
}

function detectPython(root: string, manifests: string[], runtimes: ToolchainInfo[]) {
  const pyproject = readText(root, 'pyproject.toml');
  let depCount = 0;
  if (pyproject) {
    manifests.push('pyproject.toml');
    const requires = pyproject.match(/requires-python\s*=\s*["']([^"']+)["']/i);
    const v = cleanVersion(requires?.[1]);
    if (v) runtimes.push({ name: 'python', version: v, source: 'pyproject.toml requires-python' });
  }

  const setupPy = readText(root, 'setup.py');
  if (setupPy) manifests.push('setup.py');

  for (const req of ['requirements.txt', 'requirements-dev.txt']) {
    const text = readText(root, req);
    if (!text) continue;
    manifests.push(req);
    depCount += text
      .split('\n')
      .filter((line) => /^[A-Za-z0-9._-]+\s*(===|==|>=|~=|>|<)?/.test(line.trim()) && line.trim() && !line.trim().startsWith('#'))
      .length;
  }

  const runtimeTxt = readText(root, '.python-version');
  if (runtimeTxt) {
    manifests.push('.python-version');
    const v = cleanVersion(runtimeTxt.trim());
    if (v) runtimes.push({ name: 'python', version: v, source: '.python-version' });
  }

  // Flask / Django / FastAPI from requirements.txt or pyproject.toml.
  const reqs = readText(root, 'requirements.txt') || '';
  const frameworks: [string, RegExp][] = [
    ['django', /^django\s*===?\s*([^\s"'\],]+)/im],
    ['flask', /^flask\s*===?\s*([^\s"'\],]+)/im],
    ['fastapi', /^fastapi\s*===?\s*([^\s"'\],]+)/im],
  ];
  return { reqs, pyproject: pyproject || '', frameworks, depCount };
}

function detectOthers(root: string, manifests: string[], runtimes: ToolchainInfo[], tooling: ToolchainInfo[]) {
  const goMod = readText(root, 'go.mod');
  if (goMod) {
    manifests.push('go.mod');
    const v = goMod.match(/^go\s+(\S+)/m);
    if (v) runtimes.push({ name: 'go', version: cleanVersion(v[1]), source: 'go.mod' });
  }

  const rust = readText(root, 'Cargo.toml');
  if (rust) {
    manifests.push('Cargo.toml');
    const v = rust.match(/rust-version\s*=\s*["']([^"']+)["']/);
    if (v) runtimes.push({ name: 'rust', version: cleanVersion(v[1]), source: 'Cargo.toml' });
  }

  const ruby = readText(root, '.ruby-version');
  if (ruby) {
    manifests.push('.ruby-version');
    runtimes.push({ name: 'ruby', version: cleanVersion(ruby.trim()), source: '.ruby-version' });
  }

  const nvmrc = readText(root, '.nvmrc');
  if (nvmrc) {
    manifests.push('.nvmrc');
    runtimes.push({ name: 'node', version: cleanVersion(nvmrc.trim()), source: '.nvmrc' });
  }

  const java = readText(root, 'pom.xml');
  if (java) {
    manifests.push('pom.xml');
    const v = java.match(/<maven\.compiler\.(?:source|target)>([^<]+)</);
    if (v) runtimes.push({ name: 'java', version: cleanVersion(v[1]), source: 'pom.xml' });
  }

  if (exists(root, 'Dockerfile')) {
    manifests.push('Dockerfile');
    const df = readText(root, 'Dockerfile') || '';
    const from = df.match(/^FROM\s+(\S+)/im);
    if (from) tooling.push({ name: 'docker base', version: from[1], source: 'Dockerfile' });
  }
  if (exists(root, 'docker-compose.yml')) manifests.push('docker-compose.yml');
  if (exists(root, 'docker-compose.yaml')) manifests.push('docker-compose.yaml');

  if (exists(root, 'Makefile')) manifests.push('Makefile');
  if (exists(root, 'Chart.yaml')) {
    manifests.push('Chart.yaml');
    tooling.push({ name: 'helm', version: null, source: 'Chart.yaml' });
  }
  if (exists(root, 'terraform.tf') || byExtension(root, '.tf')) {
    tooling.push({ name: 'terraform', version: null, source: '*.tf' });
  }
}

function byExtension(root: string, ext: string): boolean {
  try {
    return fs.readdirSync(root).some((f) => f.endsWith(ext));
  } catch {
    return false;
  }
}

export function analyzeRepo(root: string): RepoDetails {
  const { files } = walk(root);
  const languages = detectLanguages(root, files);

  const manifests: string[] = [];
  const runtimes: ToolchainInfo[] = [];
  const tooling: ToolchainInfo[] = [];

  let directDependencies = detectFromPackageJson(root, manifests, runtimes, tooling);

  const py = detectPython(root, manifests, runtimes);
  const pySource = py.reqs ? 'requirements.txt' : 'pyproject.toml';
  const pyText = py.reqs || py.pyproject || '';
  for (const [name, re] of py.frameworks) {
    const m = pyText.match(re);
    if (m) tooling.push({ name, version: cleanVersion(m[1]), source: pySource });
  }
  directDependencies += py.depCount;

  detectOthers(root, manifests, runtimes, tooling);

  let sizeBytes = 0;
  try {
    const walkSize = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.isDirectory()) {
          if (!SKIP_DIRS.has(entry.name) && entry.name !== '.git') walkSize(path.join(dir, entry.name));
          continue;
        }
        try {
          sizeBytes += fs.statSync(path.join(dir, entry.name)).size;
        } catch {
          /* ignore */
        }
      }
    };
    walkSize(root);
  } catch {
    /* ignore */
  }

  const totals = {
    files: [...files.values()].reduce((a, b) => a + b, 0),
    sizeBytes,
    directDependencies,
  };

  return {
    languages,
    runtimes: dedupe(runtimes),
    tooling: dedupe(tooling).slice(0, 8),
    manifests,
    totals,
  };
}

function dedupe(items: ToolchainInfo[]): ToolchainInfo[] {
  const seen = new Map<string, ToolchainInfo>();
  for (const item of items) {
    const key = item.name.toLowerCase();
    const prev = seen.get(key);
    // Prefer the entry that actually carries a version.
    if (!prev || (!prev.version && item.version)) seen.set(key, item);
  }
  return [...seen.values()];
}
