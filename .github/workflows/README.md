# Deploy pipeline

Both workflows run on the **self-hosted runner installed on the deploy host**
(`192.168.1.14`). Nothing is built on GitHub's servers and there is no registry
or SSH step: the image is built next to the Docker daemon that also runs the
container scans.

```
push to main → CI (verify + docker build) → Deploy (build here → compose up → health gate)
```

## Files

| File | Purpose |
| --- | --- |
| `.github/workflows/ci.yml` | Type check, production build, Docker build |
| `.github/workflows/deploy.yml` | Builds `source-tracking:ci`, runs compose, waits for healthy |
| `docker-compose.prod.yml` | Production compose; installed as `<DEPLOY_DIR>/docker-compose.yml` |
| `.github/actionlint.yaml` | Declares the custom `deploy` runner label |

## Runner

The runner lives in `/opt/github-actions-runner` on the deploy host:

```bash
cd /opt/github-actions-runner
docker compose logs -f          # watch it pick up jobs
docker compose ps               # status
```

It is registered with the labels `self-hosted, linux, x64, deploy` and mounts
`/var/run/docker.sock`, which is what lets the job build images and run compose.

The registration token in `.env` is only needed for the first registration; the
runner state volume keeps it across restarts.

Two settings matter and are easy to get wrong:

- `EPHEMERAL: "false"` with `DISABLE_AUTOMATIC_DEREGISTRATION: "true"`. An
  ephemeral runner deregisters itself after every job and then fails to
  reconnect with "runner registration has been deleted".
- `/opt/source-tracking` must be mounted into the runner container. The job
  reads `.env` and writes `docker-compose.yml` there, and without the mount it
  sees the container's filesystem instead of the host's.

To move the runner to a new repository, mint a token and reset the state:

```bash
gh api repos/inontz/source-tracking/actions/runners/registration-token -X POST --jq .token
```

## Runtime configuration

Secrets never come from the repository. The host keeps its own
`/opt/source-tracking/.env`:

```bash
cd /opt/source-tracking
cp .env.example .env
# PUBLIC_BASE_URL, BETTER_AUTH_SECRET, TOKEN_SECRET, OAuth client ids…
chmod 600 .env
```

The deploy step fails fast with a clear message if `.env` is missing.

`BETTER_AUTH_SECRET` and `TOKEN_SECRET` must stay stable across deploys, or
saved sessions and encrypted OAuth tokens stop working.
