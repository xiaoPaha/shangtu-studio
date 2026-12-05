# 部署 / Deployment

## 前置

- Node.js 20.11+，或 Docker。
- Flux Art API Key（仅真实出图需要）。
- 公网 HTTPS（推荐；Canvas 与剪贴板在 localhost 可用，生产应使用 HTTPS）。

## 本机

```bash
cp .env.example .env
# 编辑 .env
npm start
```

默认 `http://127.0.0.1:8787`。`PORT`、`HOST`、`APP_ORIGIN` 可覆盖。

检查：

```bash
curl http://127.0.0.1:8787/api/health
```

## Docker

```bash
cp .env.example .env
docker compose up --build
```

Compose 会把 `HOST` 设为 `0.0.0.0`，并将 `8787` 映射到宿主机。`.env` 通过 `env_file` 注入，不会进入镜像。

只构建：

```bash
docker build -t shangtu-studio .
docker run --rm -p 8787:8787 --env-file .env shangtu-studio
```

镜像以非 root 的 `node` 用户运行，并包含 `HEALTHCHECK`。

## Render / Railway / Fly.io

通用设置：

| 设置 | 值 |
| --- | --- |
| Runtime | Node 20+ |
| Build | `npm install`（无依赖，可留空） |
| Start | `npm start` |
| Health check | `/api/health` |
| Port | 平台注入的 `PORT` |
| Host | `0.0.0.0` |

环境变量：

```text
FLUX_ART_API_KEY=fa_live_...
HOST=0.0.0.0
APP_ORIGIN=https://your-app.example.com
ALLOW_CLIENT_KEY=false
RATE_LIMIT_PER_MIN=120
```

**公开部署务必设置 `ALLOW_CLIENT_KEY=false`**，否则任何访问者都可以通过你的服务端转发自己的 Key（风险有限，但不符合“只允许服务端 Key”的预期）。

## 反向代理（Nginx）

```nginx
server {
  listen 443 ssl http2;
  server_name studio.example.com;

  client_max_body_size 2m;

  location / {
    proxy_pass http://127.0.0.1:8787;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_read_timeout 90s;
  }
}
```

说明：

- 应用中的限流使用 `X-Forwarded-For` 的第一个地址。请确保代理会覆盖/清洗客户端传入的该头，否则限流可被伪造。
- 图片代理默认最长 30 秒；上游慢时适当增大 `FLUX_TIMEOUT_MS` 与 `proxy_read_timeout`。
- 启用 HTTPS 后再把 `APP_ORIGIN` 改成 `https://...`。

## Vercel / Netlify / 纯静态托管

当前服务是**长连接 Node HTTP 服务**，包含异步轮询代理与图片流；不是纯静态站点。  
你可以把 `public/` 作为静态站托管，但 `/api/*` 需要单独的 Node 运行环境。更简单的做法是使用 Docker/Render/Railway/Fly，或把 `server.mjs` 部署到支持自定义 Node 服务器的平台。

## 环境变量参考

| 变量 | 默认 | 说明 |
| --- | --- | --- |
| `PORT` | `8787` | HTTP 端口 |
| `HOST` | `127.0.0.1` | 监听地址；容器/公网设 `0.0.0.0` |
| `APP_ORIGIN` | `http://HOST:PORT` | 页面展示与链接 |
| `FLUX_ART_API_KEY` | 空 | 服务端 Key，推荐 |
| `FLUX_ART_BASE_URL` | `https://open-api.flux-art.net` | API 源站 |
| `DEFAULT_FLUX_MODEL` | `gpt-image-2.6-flare` | UI 默认模型，实时目录优先 |
| `ALLOW_CLIENT_KEY` | `true` | 是否允许浏览器临时 Key |
| `CORS_ORIGINS` | 空 | 逗号分隔的跨域白名单；默认同源 |
| `RATE_LIMIT_PER_MIN` | `120` | 每 IP 每分钟 API 请求上限 |
| `MAX_BODY_BYTES` | `2097152` | JSON 请求体上限 |
| `MAX_IMAGE_BYTES` | `20971520` | 图片代理上限 |
| `ASSET_TTL_SECONDS` | `21600` | 签名图片有效期（6 小时） |
| `ASSET_TOKEN_SECRET` | 随机 | 签名密钥；多实例部署必须固定为同一值 |
| `FLUX_TIMEOUT_MS` | `30000` | 单次上游请求超时 |

## 多实例

- `ASSET_TOKEN_SECRET` 必须一致，否则实例 A 返回的图片链接在实例 B 上无效。
- 任务轮询由浏览器发起，不依赖服务端会话，天然可水平扩展。
- 限流是**单实例内存**的；多实例需要网关层限流。
- 图片是签名 URL 直连上游 CDN，不经过共享存储。

## 运维检查

```bash
curl -sS https://your-domain/api/health
curl -sS https://your-domain/api/meta | head
curl -sS -o /dev/null -w '%{http_code}\n' https://your-domain/openapi.yaml
```

监控建议：

- `/api/health` 5xx / 超时。
- Flux Art 错误码 401/402/409/429/5xx 比例。
- 创建任务到完成的耗时。
- 图片代理 413/502。
- 每日积分消耗与失败退款。
