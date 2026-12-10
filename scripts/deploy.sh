#!/usr/bin/env sh
# 挂载目录部署的更新脚本：换完文件后跑一次，重启容器并校验版本。
#
# 用法：
#   APP_DIR=/opt/shangtu-studio CONTAINER=shangtu-studio PORT=8787 sh scripts/deploy.sh
#   （不传参数时使用上面的默认值）
#
# 前置：容器用 docker-compose.mount.yml（或等价的手工 -v 挂载）创建，
#       这样容器里的 /app 就是 APP_DIR，重启才会加载新文件。
set -eu

APP_DIR="${APP_DIR:-/opt/shangtu-studio}"
CONTAINER="${CONTAINER:-shangtu-studio}"
PORT="${PORT:-8787}"

if [ ! -f "$APP_DIR/server.mjs" ] || [ ! -f "$APP_DIR/public/index.html" ]; then
  echo "✗ $APP_DIR 看起来不是项目目录（缺少 server.mjs 或 public/index.html）" >&2
  exit 1
fi

if ! docker inspect "$CONTAINER" >/dev/null 2>&1; then
  echo "✗ 找不到容器 $CONTAINER，先核对 CONTAINER 变量" >&2
  exit 1
fi

MOUNTED="$(docker inspect "$CONTAINER" --format '{{range .Mounts}}{{.Source}} -> {{.Destination}}{{"\n"}}{{end}}' | grep -F "$APP_DIR -> /app" || true)"
if [ -z "$MOUNTED" ]; then
  echo "✗ 容器 $CONTAINER 没有把 $APP_DIR 挂到 /app，重启也不会读到新文件" >&2
  echo "  当前挂载：" >&2
  docker inspect "$CONTAINER" --format '{{range .Mounts}}  {{.Source}} -> {{.Destination}}{{"\n"}}{{end}}' >&2
  exit 1
fi

echo "→ 重启容器 $CONTAINER"
docker restart "$CONTAINER" >/dev/null

echo "→ 等待 /api/health"
i=0
while [ "$i" -lt 40 ]; do
  if body="$(curl -fsS "http://127.0.0.1:${PORT}/api/health" 2>/dev/null)"; then
    echo "  $body"
    echo "✓ 已上线：$(printf '%s' "$body" | sed -n 's/.*"version":"\([^"]*\)".*/\1/p')"
    if ! curl -fsS "http://127.0.0.1:${PORT}/" | grep -q 'open-color-picker'; then
      echo "⚠ 首页里没有选色按钮：确认 $APP_DIR 里放的是 v1.1.3 及以上版本" >&2
    fi
    exit 0
  fi
  i=$((i + 1))
  sleep 0.5
done

echo "✗ 健康检查超时，查看日志：docker logs --tail 80 $CONTAINER" >&2
exit 1
