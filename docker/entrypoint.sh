#!/bin/sh
# The Docker socket is owned by a host-specific group. We run as root only long
# enough to join that group, then drop to the unprivileged app user so the app
# never runs as root.
set -e

APP_USER="${APP_USER:-bun}"

if [ -S /var/run/docker.sock ]; then
  SOCK_GID=$(stat -c '%g' /var/run/docker.sock 2>/dev/null || echo "")
  if [ -n "$SOCK_GID" ] && [ "$SOCK_GID" != "0" ]; then
    if ! getent group "$SOCK_GID" >/dev/null 2>&1; then
      groupadd -g "$SOCK_GID" dockerhost 2>/dev/null || true
    fi
    GROUP_NAME=$(getent group "$SOCK_GID" | cut -d: -f1)
    if [ -n "$GROUP_NAME" ]; then
      usermod -aG "$GROUP_NAME" "$APP_USER" 2>/dev/null || true
    fi
  fi
fi

mkdir -p "${SCAN_DATA_DIR:-/app/data}"
chown -R "$APP_USER:$APP_USER" "${SCAN_DATA_DIR:-/app/data}" 2>/dev/null || true

exec gosu "$APP_USER" "$@"
