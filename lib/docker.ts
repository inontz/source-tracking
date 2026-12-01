import fs from 'node:fs';
import path from 'node:path';
import { run, firstLine, type RunResult } from './exec';
import { config } from './config';
import { getRunnerSettings } from './runner-settings';

const IGNORE_DIRS = new Set([
  '.git', 'node_modules', 'vendor', 'dist', 'build', '.venv', 'venv',
  '__pycache__', 'target', '.next', '.nuxt', 'coverage', '.cache',
]);

const DOCKERFILE_NAMES = /^(Dockerfile|Containerfile)(\.[\w.-]+)?$/i;

export type DockerfileInfo = { path: string; depth: number };

/** Find candidate Dockerfiles (shallow-first) so the user can pick one. */
export function findDockerfiles(root: string, maxDepth = 4): DockerfileInfo[] {
  const results: DockerfileInfo[] = [];

  const walk = (dir: string, depth: number) => {
    if (depth > maxDepth || results.length > 50) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name === '.git') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (IGNORE_DIRS.has(entry.name)) continue;
        walk(full, depth + 1);
      } else if (entry.isFile() && DOCKERFILE_NAMES.test(entry.name)) {
        const rel = path.relative(root, full).split(path.sep).join('/');
        results.push({ path: rel, depth });
      }
    }
  };

  walk(root, 0);
  results.sort((a, b) => a.depth - b.depth || a.path.localeCompare(b.path));
  return results;
}

export type DockerHealth = {
  ok: boolean;
  host: string;
  version: string | null;
  error: string | null;
};

/** Ask the Docker engine for its version; used by the health endpoint. */
export async function dockerHealth(): Promise<DockerHealth> {
  const runner = getRunnerSettings();
  const res = await run(runner.dockerBin, ['version', '--format', '{{.Server.Version}}'], {
    timeoutMs: 20000,
    env: { DOCKER_HOST: runner.dockerHost, DOCKER_CLI_HINTS: 'false' },
  });
  const version = res.stdout.trim();
  return {
    ok: res.code === 0 && /^\d+\./.test(version),
    host: runner.dockerHost,
    version: version || null,
    error: res.code === 0 ? null : firstLine(res.stderr, 'docker unreachable'),
  };
}

export function dockerEnv(extra: Record<string, string> = {}): Record<string, string> {
  const runner = getRunnerSettings();
  return {
    DOCKER_HOST: runner.dockerHost,
    DOCKER_CLI_HINTS: 'false',
    // Remote hosts reached over ssh:// may not ship buildx; the legacy
    // builder works there and streams plain progress without it.
    DOCKER_BUILDKIT: '0',
    ...extra,
  };
}

export async function buildImage({
  contextDir, dockerfile, tag, log, signal,
}: {
  contextDir: string;
  dockerfile: string;
  tag: string;
  log: (message: string) => void;
  signal?: AbortSignal;
}): Promise<RunResult> {
  return run(
    getRunnerSettings().dockerBin,
    ['build', '--file', dockerfile, '--tag', tag, '.'],
    {
      cwd: contextDir,
      timeoutMs: config.buildTimeoutMs,
      signal,
      env: dockerEnv(),
      onLine: (_stream, line) => log(line.replace(/^#\d+\s*/, '').slice(0, 500)),
    },
  );
}

export async function saveImage(
  tag: string,
  outFile: string,
  log: (message: string) => void,
  signal?: AbortSignal,
): Promise<RunResult> {
  const res = await run(
    getRunnerSettings().dockerBin,
    ['save', '--output', outFile, tag],
    { timeoutMs: config.buildTimeoutMs, signal, env: dockerEnv() },
  );
  if (res.code !== 0) log('docker save failed: ' + firstLine(res.stderr));
  return res;
}

export async function removeImage(tag: string): Promise<void> {
  await run(getRunnerSettings().dockerBin, ['image', 'rm', '--force', tag], {
    timeoutMs: 60000,
    env: dockerEnv(),
  });
}
