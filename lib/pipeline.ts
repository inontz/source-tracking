import fs from 'node:fs';
import path from 'node:path';
import { config, STAGES, type StageKey } from './config';
import { getRunnerSettings } from './runner-settings';
import { run, firstLine } from './exec';
import { emit } from './bus';
import { parseRepoUrl, isValidRef } from './repo';
import { runGitleaks, runSemgrep, runTrivyFs, runTrivyConfig, runTrivyImage } from './scanners';
import { findDockerfiles, buildImage, saveImage, removeImage, dockerHealth, type DockerfileInfo } from './docker';
import { analyzeRepo } from './repo-details';
import {
  getScan, updateScan, setStage, addFindings, addEvent, recomputeStats, plannedStages,
} from './store';
import { now } from './db';
import { resolveToken, credentialArgs, scrubSecrets, looksLikeAuthError, dropScanToken } from './auth';

/**
 * The scan queue must be a single instance for the whole process. Next.js
 * evaluates modules per route chunk, so without globalThis the route that
 * starts a scan could queue it into a different array than the one the
 * worker loop is draining.
 */
type QueueState = {
  queue: string[];
  active: number;
  controllers: Map<string, AbortController>;
  initialized?: boolean;
};

const globalRef = globalThis as typeof globalThis & { __stScanQueue?: QueueState };

const state: QueueState = globalRef.__stScanQueue ?? (globalRef.__stScanQueue = {
  queue: [],
  active: 0,
  controllers: new Map(),
});

class CancelledError extends Error {}

export function enqueue(scanId: string): void {
  state.queue.push(scanId);
  pump();
}

function pump(): void {
  while (state.active < getRunnerSettings().maxConcurrentScans && state.queue.length > 0) {
    const scanId = state.queue.shift() as string;
    state.active += 1;
    runPipeline(scanId)
      .catch((err) => {
        console.error(`[scan ${scanId}] crashed:`, err);
      })
      .finally(() => {
        state.active -= 1;
        pump();
      });
  }
}

export function queueDepth(): { active: number; queued: number } {
  return { active: state.active, queued: state.queue.length };
}

export function cancel(scanId: string): void {
  state.controllers.get(scanId)?.abort();
}

function makeLogger(scanId: string) {
  return (level: 'info' | 'error', stage: string | null) => (message: string) => {
    addEvent(scanId, level, message, stage);
    emit(scanId, 'log', { level, stage, message: String(message) });
  };
}

/**
 * Pick the most informative line from git's stderr. Git prints "Cloning into
 * ..." first, which tells the user nothing about why a clone failed.
 */
function meaningfulGitError(stderr: string, token?: string | null): string {
  const lines = String(stderr || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .filter((l) => !/^Cloning into\b/i.test(l))
    .filter((l) => !/^warning:/i.test(l));
  const text = lines.length ? lines[lines.length - 1] : firstLine(stderr, 'git error');
  return scrubSecrets(text, token).slice(0, 300);
}

function workspaceFor(scanId: string): string {
  return path.join(config.workspaceDir, scanId);
}

function selectDockerfile(options: any, dockerfiles: DockerfileInfo[]): DockerfileInfo | null {
  if (options.dockerfile) {
    const wanted = String(options.dockerfile);
    return dockerfiles.find((d) => d.path === wanted) || { path: wanted, depth: 0 };
  }
  return dockerfiles[0] || null;
}

async function withStageGuard<T>(signal: AbortSignal, fn: () => Promise<T>): Promise<T> {
  if (signal.aborted) throw new CancelledError();
  return fn();
}

async function runPipeline(scanId: string): Promise<void> {
  const scan = getScan(scanId);
  if (!scan) return;

  const controller = new AbortController();
  state.controllers.set(scanId, controller);
  const signal = controller.signal;

  const options: any = scan.options || {};
  const log = makeLogger(scanId);
  const workDir = path.join(workspaceFor(scanId), '.scan');
  fs.mkdirSync(workDir, { recursive: true });

  let repo;
  try {
    repo = parseRepoUrl(scan.repo_url);
  } catch (err: any) {
    updateScan(scanId, { status: 'failed', error: err.message, finished_at: now() });
    log('error', null)(err.message);
    state.controllers.delete(scanId);
    return;
  }

  if (scan.ref && !isValidRef(scan.ref)) {
    updateScan(scanId, { status: 'failed', error: 'Invalid branch/ref', finished_at: now() });
    state.controllers.delete(scanId);
    return;
  }

  updateScan(scanId, {
    status: 'running', started_at: now(), stage: 'prepare', progress: 1, error: null,
  });
  emit(scanId, 'status', { status: 'running', stage: 'prepare', progress: 1 });

  const stageWeights: Record<StageKey, number> = {
    prepare: 8, secrets: 17, sast: 30, dependencies: 20, misconfig: 10, build: 10, image: 5,
  };
  const planned: StageKey[] = plannedStages(options);
  const totalWeight = planned.reduce((acc, k) => acc + (stageWeights[k] || 0), 0) || 1;
  let completedWeight = 0;

  const startStage = (key: StageKey): number => {
    setStage(scanId, key, { status: 'running', started_at: now() });
    updateScan(scanId, { stage: key });
    emit(scanId, 'stage', { stage: key, status: 'running' });
    log('info', key)(`▶ ${key} started`);
    return Date.now();
  };

  const endStage = (
    key: StageKey,
    startedAt: number,
    detail?: string | null,
    ok = true,
    errorDetail?: string | null,
  ): void => {
    const duration = Date.now() - startedAt;
    completedWeight += stageWeights[key] || 0;
    const progress = Math.min(99, Math.round((completedWeight / totalWeight) * 100));
    const finalDetail = ok ? detail || null : errorDetail || detail || null;

    setStage(scanId, key, {
      status: ok ? 'completed' : 'failed',
      detail: finalDetail,
      finished_at: now(),
      duration_ms: duration,
    });
    updateScan(scanId, { progress });
    emit(scanId, 'stage', {
      stage: key, status: ok ? 'completed' : 'failed', detail: finalDetail, progress,
    });
    log(ok ? 'info' : 'error', key)(
      `■ ${key} ${ok ? 'completed' : 'failed'} in ${(duration / 1000).toFixed(1)}s${finalDetail ? ' — ' + finalDetail : ''}`,
    );
  };

  try {
    // ---------- prepare: clone ----------
    let stageStart = startStage('prepare');
    const cloneDir = path.join(workspaceFor(scanId), 'repo');
    fs.rmSync(cloneDir, { recursive: true, force: true });

    const resolved = await resolveToken(scanId, repo.provider, scan.session_id, repo.host, scan.user_id);
    const token = resolved.token;
    const cred = credentialArgs(repo.provider, token);

    if (token) {
      updateScan(scanId, { cloned_with_token: 1 });
      const via = resolved.source === 'oauth'
        ? `OAuth (${resolved.account || repo.provider})`
        : resolved.source === 'login' ? `${repo.provider} sign-in`
          : resolved.source === 'manual' ? 'manually supplied token' : 'server token';
      log('info', 'prepare')(`Using ${repo.provider} credentials via ${via}`);
    }

    const cloneArgs = ['clone', '--depth', '1', '--no-tags'];
    if (scan.ref) cloneArgs.push('--branch', scan.ref);
    cloneArgs.push('--', repo.cloneUrl, cloneDir);

    const clone = await run(config.gitBin, [...cred.args, ...cloneArgs], {
      timeoutMs: config.cloneTimeoutMs,
      signal,
      env: { GIT_TERMINAL_PROMPT: '0', ...cred.env },
      onLine: (_s, line) => log('info', 'prepare')(scrubSecrets(line.slice(0, 300), token)),
    });

    if (clone.code !== 0) {
      const raw = meaningfulGitError(clone.stderr, token);
      if (!token && looksLikeAuthError(clone.stderr)) {
        throw new Error(
          `Clone failed: ${raw} — this looks like a private repository. ` +
          'Connect a GitHub/GitLab account or add an access token when starting the scan.',
        );
      }
      if (token && looksLikeAuthError(clone.stderr)) {
        throw new Error(
          `Clone failed: ${raw} — the access token was rejected. Check that it is valid, not expired, and has read access to this repository.`,
        );
      }
      throw new Error(`Clone failed: ${raw}`);
    }

    const sha = await run(config.gitBin, ['rev-parse', 'HEAD'], { cwd: cloneDir, timeoutMs: 20000 });
    const branch = await run(config.gitBin, ['rev-parse', '--abbrev-ref', 'HEAD'], {
      cwd: cloneDir, timeoutMs: 20000,
    });

    const dockerfiles = findDockerfiles(cloneDir);

    // Describe the project itself: languages, runtime versions, tooling.
    let repoDetails = null;
    try {
      repoDetails = analyzeRepo(cloneDir);
    } catch (err) {
      log('error', 'prepare')(`Could not read repository details: ${(err as Error).message}`);
    }

    updateScan(scanId, {
      clone_path: cloneDir,
      commit_sha: sha.stdout.trim() || null,
      default_branch: branch.stdout.trim() || null,
      stats: { ...(scan.stats || {}), dockerfiles, repo: repoDetails },
    });
    endStage('prepare', stageStart, `commit ${(sha.stdout.trim() || '').slice(0, 12)}`);

    if (signal.aborted) throw new CancelledError();

    // ---------- secrets ----------
    stageStart = startStage('secrets');
    const secrets = await withStageGuard(signal, () =>
      runGitleaks({ cwd: cloneDir, workDir, log: log('info', 'secrets'), signal }));
    const addedSecrets = addFindings(scanId, secrets.findings);
    endStage('secrets', stageStart, secrets.error || `${addedSecrets} finding(s)`, !secrets.error, secrets.error);

    if (signal.aborted) throw new CancelledError();

    // ---------- sast ----------
    stageStart = startStage('sast');
    const sast = await withStageGuard(signal, () =>
      runSemgrep({ cwd: cloneDir, workDir, log: log('info', 'sast'), signal }));
    const addedSast = addFindings(scanId, sast.findings);
    endStage('sast', stageStart, sast.error || `${addedSast} finding(s)`, !sast.error, sast.error);

    // ---------- dependencies + misconfig ----------
    if (planned.includes('dependencies')) {
      if (signal.aborted) throw new CancelledError();
      stageStart = startStage('dependencies');
      const deps = await withStageGuard(signal, () =>
        runTrivyFs({ cwd: cloneDir, workDir, log: log('info', 'dependencies'), signal }));
      const addedDeps = addFindings(scanId, deps.findings);
      endStage('dependencies', stageStart, deps.error || `${addedDeps} finding(s)`, !deps.error, deps.error);
    }

    if (planned.includes('misconfig')) {
      if (signal.aborted) throw new CancelledError();
      stageStart = startStage('misconfig');
      const mis = await withStageGuard(signal, () =>
        runTrivyConfig({ cwd: cloneDir, workDir, log: log('info', 'misconfig'), signal }));
      const addedMis = addFindings(scanId, mis.findings);
      endStage('misconfig', stageStart, mis.error || `${addedMis} finding(s)`, !mis.error, mis.error);
    }

    // ---------- build + image scan ----------
    if (planned.includes('build')) {
      if (signal.aborted) throw new CancelledError();
      stageStart = startStage('build');

      const health = await dockerHealth();
      if (!health.ok) {
        endStage('build', stageStart, `Docker engine unreachable (${health.host}): ${health.error}`, false, health.error);
        setStage(scanId, 'image', { status: 'skipped', detail: 'Build did not complete' });
        emit(scanId, 'stage', { stage: 'image', status: 'skipped' });
      } else {
        const chosen = selectDockerfile(options, dockerfiles);
        if (!chosen) {
          endStage('build', stageStart, 'No Dockerfile found in repository', false, 'No Dockerfile');
          setStage(scanId, 'image', { status: 'skipped', detail: 'No Dockerfile to build' });
          emit(scanId, 'stage', { stage: 'image', status: 'skipped' });
        } else {
          const dockerfileAbs = path.join(cloneDir, chosen.path);
          const contextDir = options.buildContext
            ? path.join(cloneDir, options.buildContext)
            : path.dirname(dockerfileAbs);
          const tag = `st-scan/${scanId.slice(0, 8)}:latest`.toLowerCase();

          log('info', 'build')(`Using Dockerfile ${chosen.path}`);
          const build = await buildImage({
            contextDir,
            dockerfile: dockerfileAbs,
            tag,
            log: log('info', 'build'),
            signal,
          });

          if (build.code !== 0) {
            const msg = build.timedOut ? 'Build timed out' : firstLine(build.stderr, 'build failed');
            endStage('build', stageStart, msg, false, msg);
            setStage(scanId, 'image', { status: 'skipped', detail: 'Build failed' });
            emit(scanId, 'stage', { stage: 'image', status: 'skipped' });
          } else {
            updateScan(scanId, { image_tag: tag });
            endStage('build', stageStart, `image ${tag}`, true);
            if (signal.aborted) throw new CancelledError();

            stageStart = startStage('image');
            const tarPath = path.join(workDir, 'image.tar');
            const saved = await saveImage(tag, tarPath, log('info', 'image'), signal);

            if (saved.code !== 0) {
              endStage('image', stageStart, 'Failed to export image for scanning', false, 'docker save failed');
            } else {
              const img = await withStageGuard(signal, () =>
                runTrivyImage({
                  imageTar: tarPath, imageLabel: tag, workDir, log: log('info', 'image'), signal,
                }));
              const addedImg = addFindings(scanId, img.findings);
              endStage('image', stageStart, img.error || `${addedImg} finding(s)`, !img.error, img.error);
              fs.rmSync(tarPath, { force: true });
            }
            await removeImage(tag);
          }
        }
      }
    }

    if (signal.aborted) throw new CancelledError();

    const stats = recomputeStats(scanId);
    updateScan(scanId, { status: 'completed', finished_at: now(), progress: 100, stage: null });
    emit(scanId, 'status', { status: 'completed', progress: 100, stats });
    log('info', null)(`Scan completed with score ${stats.score} (${stats.grade}) — ${stats.total} finding(s)`);
  } catch (err: any) {
    const cancelled = err instanceof CancelledError || signal.aborted;
    const message = cancelled ? 'Scan cancelled' : err.message || 'Scan failed';

    updateScan(scanId, {
      status: cancelled ? 'cancelled' : 'failed',
      error: message,
      finished_at: now(),
      stage: null,
      score: null,
    });
    emit(scanId, 'status', { status: cancelled ? 'cancelled' : 'failed', error: message });
    log('error', null)(message);

    // Mark any still-running stage as failed.
    const fresh = getScan(scanId);
    for (const st of fresh?.stages || []) {
      if (st.status === 'running' || st.status === 'pending') {
        setStage(scanId, st.key, {
          status: st.key === fresh?.stage ? 'failed' : 'skipped',
          detail: cancelled ? 'Cancelled' : 'Aborted',
          finished_at: now(),
        });
      }
    }
  } finally {
    state.controllers.delete(scanId);
    dropScanToken(scanId);
    // Clean up the checkout to keep the disk tidy; keep nothing sensitive around.
    try {
      fs.rmSync(path.join(workspaceFor(scanId), 'repo'), { recursive: true, force: true });
      fs.rmSync(workDir, { recursive: true, force: true });
    } catch {
      /* best effort */
    }
  }
}

export { STAGES };
