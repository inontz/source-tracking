# Deploy pipeline

`.github/workflows/ci.yml` runs on every pull request and push to `main`:
type check, production build, then a Docker build to prove the image still
compiles. It reads no secrets.

`.github/workflows/deploy.yml` runs **after CI succeeds on `main`** (or when
triggered manually). It builds the image, pushes it to GHCR, then pulls that
exact digest on the server and restarts the container.

```
push to main → CI (verify + docker build) → Deploy (push image → ssh → compose up → health gate)
```

## One-time setup

### 1. Make the package pullable

The first push creates a private GHCR package. Either make it public
(Package settings → Change visibility → Public), or keep it private and set
`GHCR_USER` / `GHCR_TOKEN` in the server's `.env` (a token with `read:packages`).

### 2. Repository secrets

Settings → Secrets and variables → Actions:

| Secret | Required | Notes |
| --- | --- | --- |
| `DEPLOY_HOST` | yes | Server hostname or IP |
| `DEPLOY_USER` | yes | SSH user (needs Docker access) |
| `DEPLOY_SSH_KEY` | yes | Private key with access to `DEPLOY_USER` |
| `DEPLOY_PATH` | yes | Directory holding `docker-compose.yml` and `.env`, e.g. `/opt/source-tracking` |
| `DEPLOY_PORT` | no | SSH port, defaults to 22 |

`GITHUB_TOKEN` is used automatically to push the image — no extra secret needed.

### 3. Create the `production` environment

Settings → Environments → New environment → `production`. Adding required
reviewers here makes every deploy wait for approval.

### 4. Runtime configuration on the server

The workflow copies `docker-compose.prod.yml` but **not** `.env`: secrets stay
on the server. Create it once from `.env.example`:

```bash
cd /opt/source-tracking
cp .env.example .env
# fill in PUBLIC_BASE_URL, BETTER_AUTH_SECRET, OAuth client ids, GITLAB_BASE_URL…
```

`BETTER_AUTH_SECRET` and `TOKEN_SECRET` must stay stable across deploys, or
saved sessions and encrypted OAuth tokens stop working.
