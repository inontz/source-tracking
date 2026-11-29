# Deploy pipeline

```
push to main → CI (typecheck + build + docker build)
             → Deploy (build → push to Nexus → ssh → compose pull by digest → health gate)
```

Both jobs run on **GitHub-hosted runners**. The image is published to the
self-hosted **Nexus** registry and pulled by the deploy host, so nothing is
built on the server.

## Registry

`docker-compose.prod.yml` defaults to:

```
nexus.inontz.me/docker-hosted/source-tracking:latest
```

Note the reference has no `/repository/` segment: Docker splits a reference as
`<host>/<repo>/<image>`, so the Nexus UI path `…/repository/docker-hosted/…`
produces a 404. Verified against the live registry.

Pulling from `docker-hosted` is **anonymous** — only pushing needs credentials,
which is why the deploy job does not log in at all.

CI tags each build with `latest` plus `sha-<commit>`. The deploy step pins the
digest (`.../source-tracking@sha256:…`) so a retagged `latest` can never change
what runs on the host.

## Required repository secrets

Settings → Secrets and variables → Actions:

| Secret | Purpose |
| --- | --- |
| `NEXUS_USERNAME` | Nexus user that may push/pull the docker-hosted repo |
| `NEXUS_PASSWORD` | Its password or token |
| `DEPLOY_HOST` | Deploy host (`192.168.1.14`) |
| `DEPLOY_USER` | SSH user on the deploy host |
| `DEPLOY_SSH_KEY` | Private key for that user |
| `DEPLOY_PATH` | Directory with `docker-compose.yml` + `.env`, e.g. `/opt/source-tracking` |
| `DEPLOY_PORT` | SSH port (optional, defaults to 22) |

The Nexus user needs the `nx-repository-view-docker-docker-hosted-*` privileges
(browse, read, add, edit) on the `docker-hosted` repository.

## Runtime configuration

Secrets never come from the repository. The host keeps `/opt/source-tracking/.env`:

```bash
cd /opt/source-tracking
cp .env.example .env
# PUBLIC_BASE_URL, BETTER_AUTH_SECRET, TOKEN_SECRET, OAuth client ids…
chmod 600 .env
```

`BETTER_AUTH_SECRET` and `TOKEN_SECRET` must stay stable across deploys, or
saved sessions and encrypted OAuth tokens stop working.

## `production` environment

Settings → Environments → `production`. Add required reviewers to gate deploys.
