# 部署 / Deployment

## 前置

- Node.js 20.11+，或 Docker。
- Flux Art API Key（仅真实出图需要）。
- 公网 HTTPS（推荐；Canvas 与剪贴板在 localhost 可用，生产应使用 HTTPS）。

## 先判断：GitHub Pages 不适合完整系统

GitHub Pages 是**纯静态托管**，不执行 `server.mjs`，也不提供 `/api/*`。本项目的静态前端依赖：

- `POST /api/optimize`：提示词优化
- `POST /api/uploads`：原图上传
- `GET/POST /api/flux/*`：Flux Art 服务端代理
- `/api/assets/*`：图片代理

如果只把 `public/` 放到 Pages，页面外壳会打开，但初始化请求 `/api/meta` 会 404，提示词优化、上传和出图都不可用。

所以：

- **完整应用**：Docker / Render / Railway / Fly.io / 自建 Node。
- **GitHub Pages**：仅适合放文档、截图或纯静态展示页。
- 不要把 Flux Art Key 放进 Pages 的前端代码来“绕过”后端；这会把 Key 暴露给所有访问者。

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

### 挂载目录部署（更新不用 build）

镜像只当 Node 运行时，代码用宿主机目录挂进 `/app`。之后更新代码 = 替换文件 + `docker restart`，不必重新构建镜像。

```bash
# 1. 宿主机准备项目目录（node 发布包解压后应有 server.mjs、public/、src/、data/、openapi.yaml）
sudo mkdir -p /opt/shangtu-studio
sudo unzip -o shangtu-studio-node-v1.1.3.zip -d /tmp/shangtu-release
sudo cp -r /tmp/shangtu-release/shangtu-studio-node-v1.1.3/. /opt/shangtu-studio/
sudo cp /opt/shangtu-studio/.env.example /opt/shangtu-studio/.env   # 首次部署才需要，之后不要覆盖
sudo chmod -R a+rX /opt/shangtu-studio

# 2. 用挂载版 compose 起容器（镜像拉官方 node:22-alpine，不 build 本项目）
cd /opt/shangtu-studio
APP_DIR=/opt/shangtu-studio docker compose -f docker-compose.mount.yml up -d
```

`docker-compose.mount.yml` 里的关键配置：

```yaml
volumes:
  - ${APP_DIR:-/opt/shangtu-studio}:/app:ro
working_dir: /app
command: ["node", "server.mjs"]
```

几个必须知道的点：

- **挂载会整体覆盖镜像里的 `/app`**，所以宿主机目录必须是完整可运行的（`server.mjs`、`src/`、`data/`、`public/`、`openapi.yaml` 缺一不可）。
- 如果已有同名容器（比如旧的 compose 项目），`up -d` 会报名字冲突：先 `docker rm -f shangtu-studio`，或改 `container_name` 与端口后再起。
- `.env` 放在这个目录里即可：`src/config.mjs` 会从**进程工作目录**读取 `.env`，容器内工作目录就是 `/app`。
- 静态文件是**每次请求重新读取**的（`server.mjs` 的 `serveStatic`），所以改 `public/` 不重启也能生效；但改 `server.mjs` / `src/` / `data/` 必须 `docker restart`。
- 宿主机端口、反向代理目标都不用改，仍是容器里的 `8787`。
- 目录权限：容器默认以 root 运行、挂载只读，`0644` 文件即可；若想用非 root 运行，加 `user: "1000:1000"` 并 `chown -R 1000:1000 /opt/shangtu-studio`。

以后每次发布只做三步：

```bash
# 1. 覆盖新版本文件（保留 .env）
unzip -o shangtu-studio-node-v1.1.3.zip -d /tmp/release
cp -r /tmp/release/shangtu-studio-node-v1.1.3/. /opt/shangtu-studio/

# 2. 重启容器 + 自动健康检查（会校验容器确实挂载了该目录）
sh /opt/shangtu-studio/scripts/deploy.sh

# 3. 浏览器 Ctrl+F5
```

手动验证：

```bash
docker inspect shangtu-studio --format '{{range .Mounts}}{{.Source}} -> {{.Destination}}{{"\n"}}{{end}}'
curl -s http://127.0.0.1:8787/api/health     # version 应等于 package.json 里的版本
curl -s http://127.0.0.1:8787/ | grep -c open-color-picker
```

`/api/health` 返回的 `version` 直接来自 `package.json`，是判断"线上到底跑的是哪份代码"最快的办法。

<a id="image-edit"></a>

## 图片上传与原图修改（image-edit）

Flux Art 的 `image_urls` 必须是**公网 HTTPS、模型可访问**的地址。因此“上传原图 → edit 出图”能否直接工作，取决于服务端是否能给出公网图片地址。

### 公网部署（推荐）

如果应用本身就在 `https://studio.example.com`：

```bash
PUBLIC_BASE_URL=https://studio.example.com
APP_ORIGIN=https://studio.example.com
```

上传后服务端会返回：

```text
https://studio.example.com/api/uploads/<random-token>
```

这个地址会被写入 Flux Art 的 `image_urls`。反向代理需要允许上传请求体：

```nginx
client_max_body_size 15m;
```

### 本地 + HTTPS 隧道

本地 `http://127.0.0.1:8790` 无法被 Flux Art 访问。可以把本地端口通过 HTTPS 隧道暴露：

```bash
cloudflared tunnel --url http://127.0.0.1:8790
```

拿到类似 `https://random-words.trycloudflare.com` 的地址后，在 `.env`：

```bash
PUBLIC_BASE_URL=https://random-words.trycloudflare.com
```

重启应用。此时上传会生成公网 URL，Flux Art 可以读取。注意隧道是临时的、地址会变化，且它会让上传图片在有效期内通过公网可访问（token 不可猜测，但不是私密存储）。

### 不配置公网地址

- 上传：可预览。
- 提示词：可生成完整的 `IMAGE EDIT` 中英指令。
- 出图工坊：会阻止直接提交 edit 任务，并提示配置 `PUBLIC_BASE_URL` 或粘贴已有公网 URL。
- 仍可复制提示词到 Flux Art 网页版手动上传原图。

### 上传存储

- 只接受 JPEG / PNG / WebP，校验文件魔数。
- 内存存储，不写磁盘，默认 1 小时过期。
- 默认单文件 10MB、总量 64MB、最多 20 个。
- 多实例部署时上传只存在接收请求的实例；公网 URL 访问另一实例会 404。需要 sticky session 或共享存储（当前版本未内置）。
- 服务重启后上传丢失。
- 敏感商品图请先评估是否允许通过公网 token URL 短期访问。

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
PUBLIC_BASE_URL=https://your-app.example.com
ALLOW_CLIENT_KEY=false
RATE_LIMIT_PER_MIN=120
```

**公开部署务必设置 `ALLOW_CLIENT_KEY=false`**，否则任何访问者都可以通过你的服务端转发自己的 Key（风险有限，但不符合“只允许服务端 Key”的预期）。

## 反向代理（Nginx）

```nginx
server {
  listen 443 ssl http2;
  server_name studio.example.com;

  client_max_body_size 15m;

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
| `PUBLIC_BASE_URL` | 空 | 上传图的公网 HTTPS origin，用于 Flux Art `image_urls` |
| `UPLOAD_TTL_SECONDS` | `3600` | 上传图有效期 |
| `MAX_UPLOAD_BYTES` | `10485760` | 单张上传上限 |
| `UPLOAD_MAX_TOTAL_BYTES` | `67108864` | 上传内存总上限 |
| `UPLOAD_MAX_ITEMS` | `20` | 最多保留上传数量 |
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
