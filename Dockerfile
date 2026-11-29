# syntax=docker/dockerfile:1

# The Docker CLI only — the app talks to the host daemon over the mounted
# socket, so it never needs a daemon of its own.
FROM docker:27-cli AS dockercli

# ---- deps: install node_modules with Bun ----
FROM oven/bun:1.4-debian AS deps
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

# ---- build: compile the Next.js standalone bundle ----
FROM oven/bun:1.4-debian AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN bun run build

# ---- runtime ----
FROM oven/bun:1.4-debian AS runtime

ENV DEBIAN_FRONTEND=noninteractive \
    NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=4173 \
    HOSTNAME=0.0.0.0 \
    SCAN_DATA_DIR=/app/data \
    SEMGREP_SEND_METRICS=off \
    TRIVY_NO_PROGRESS=true

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        git ca-certificates curl tini python3 python3-venv gosu \
    && rm -rf /var/lib/apt/lists/*

# Scanner binaries pinned to known-good versions.
ARG TRIVY_VERSION=0.76.2
ARG GITLEAKS_VERSION=8.22.1
RUN set -eux; \
    arch="$(dpkg --print-architecture)"; \
    case "$arch" in \
      amd64) trivy_arch=64bit; gitleaks_arch=x64 ;; \
      arm64) trivy_arch=ARM64; gitleaks_arch=arm64 ;; \
      *) echo "unsupported arch $arch" >&2; exit 1 ;; \
    esac; \
    curl -fsSL -o /tmp/trivy.tgz \
      "https://github.com/aquasecurity/trivy/releases/download/v${TRIVY_VERSION}/trivy_${TRIVY_VERSION}_Linux-${trivy_arch}.tar.gz"; \
    tar -xzf /tmp/trivy.tgz -C /usr/local/bin trivy; \
    curl -fsSL -o /tmp/gitleaks.tgz \
      "https://github.com/gitleaks/gitleaks/releases/download/v${GITLEAKS_VERSION}/gitleaks_${GITLEAKS_VERSION}_linux_${gitleaks_arch}.tar.gz"; \
    tar -xzf /tmp/gitleaks.tgz -C /usr/local/bin gitleaks; \
    rm -f /tmp/trivy.tgz /tmp/gitleaks.tgz; \
    trivy --version; gitleaks version

# semgrep lives in a virtualenv so it never fights the system Python.
ENV SEMGREP_BIN=/opt/semgrep/bin/semgrep
RUN python3 -m venv /opt/semgrep \
    && /opt/semgrep/bin/pip install --no-cache-dir --upgrade pip \
    && /opt/semgrep/bin/pip install --no-cache-dir semgrep==1.186.0 \
    && /opt/semgrep/bin/semgrep --version

COPY --from=dockercli /usr/local/bin/docker /usr/local/bin/docker

WORKDIR /app

# Standalone output bundles only the runtime dependencies it actually needs.
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public
COPY docker/entrypoint.sh /usr/local/bin/entrypoint.sh

RUN chmod +x /usr/local/bin/entrypoint.sh \
    && mkdir -p /app/data \
    && chown -R bun:bun /app

EXPOSE 4173
VOLUME ["/app/data"]

HEALTHCHECK --interval=30s --timeout=10s --start-period=25s --retries=3 \
  CMD bun -e "fetch('http://127.0.0.1:'+(process.env.PORT||4173)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["/usr/bin/tini", "--", "/usr/local/bin/entrypoint.sh"]
CMD ["bun", "server.js"]
