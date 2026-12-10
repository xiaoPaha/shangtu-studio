# Changelog

All notable changes to this project will be documented here.

## [1.1.3] — 2026-12-11

### Changed

- 「选色」按钮更醒目：绿色描边与标签、悬停浅绿底，选中后变为实心绿并显示「已选 N」。
- 品牌色标签补充「可多选」提示，按钮增加读屏说明（单选 / 多选，最多 8 个）。
- `/api/health` 的 `version` 改为直接读取 `package.json`，发版不再出现"页面是新的、版本号还是旧"的误判。

### Added

- `docker-compose.mount.yml`：把宿主机目录挂到 `/app` 的部署方式，更新代码只需替换文件 + `docker restart`，不用重新 build。
- `scripts/deploy.sh`：挂载部署的一键更新脚本，重启前校验容器确实挂载了目标目录，重启后校验版本与首页资源。
- `docs/deployment.md` 增加「挂载目录部署（更新不用 build）」章节。

### Removed

- 首页删除「05 — OPENAPI」与「06 — OPEN SOURCE READY」两个版块，顶部导航与页脚里的 API / 开源 / OpenAPI 入口一并移除。
- 首页统计第 4 项由「01 OpenAPI 链路」改为「04 海报版式」。

> 仅移除页面上的版块与入口；`/api/*` 服务、`openapi.yaml` 与 README 中的接口文档保持不变。

## [1.1.2] — 2026-12-10

### Added

- 品牌色字段右侧新增「选色」按钮和多选弹窗。
- 24 个精选品牌色 + 系统取色器 + 自定义 HEX。
- 支持单选/多选、去重、单个移除、清空，最多 8 个颜色；应用后同步到提示词与策略色盘。

### Changed

- 品牌色字段从纯文本输入改为「文本 + 选色按钮」组合。
- README 增加品牌色多选截图与说明。

## [1.1.1] — 2026-12-10

### Changed

- 提示词工作台初始不再自动填入美妆示例；商品名、品牌、卖点、人群、活动等字段默认留空。
- 示例内容改为输入框内的占位提示（`例：...`），不参与提交；点击「美妆 / 3C / 玩具 / 食品」示例按钮时才真正填入。
- 初始策略预览改为 `LIVE PREVIEW` / `等待你的商品`，避免把示例数据误认为已填写。
- README 的工作台截图同步为空白表单状态。

## [1.1.0] — 2026-12-05

### Added

- 原图修改：上传 JPG/PNG/WebP，六种修改预设，中文 + English edit instruction。
- 原图修改会生成独立 `IMAGE EDIT` 提示词段、edit 负面词、`edit.ready` 就绪状态。
- `POST /api/uploads` 与 `GET /api/uploads/:token`：内存存储、魔数校验、TTL、不可猜测 URL。
- 公网原图 URL 支持：配置 `PUBLIC_BASE_URL` 后自动生成 Flux Art 可读取的 `image_urls`。
- 玩具潮玩品类：积木、毛绒、手办、模型；独立材质/场景/光向/安全合规预设与示例简报。
- 新增玩具展示资产；演示 chips 增加「玩具」。
- 浏览器端严格阻止“只有本地预览却提交 edit”的误操作，并给出部署/公网 URL 指引。
- 测试覆盖上传 API、原图修改提示词、玩具品类、edit 负面词与 readiness。

### Changed

- 版本升级到 1.1.0；OpenAPI 增加 uploads 路径与 edit schema 字段。
- 部署文档增加公网图片、Cloudflare Tunnel、反向代理上传体积与内存存储说明。

## [1.0.0] — 2026-12-05

### Added

- 5 类电商工作流：白底、促销、场景、系列一致性、详情页。
- 本地确定性提示词优化引擎：豆包中文、Flux 英文、负面词、系统指令、结构 JSON。
- 视觉 DNA、系列 3 帧脚本、详情页 6 屏脚本。
- 40 条中英双语提示词库。
- Flux Art OpenAPI 服务端代理：模型目录、任务创建、轮询、错误映射、签名图片代理。
- Canvas 海报合成器：4 种版式、浅色/深色字、强调色、PNG 导出。
- Brief Score、合规初筛、优化建议、豆包追问模板。
- OpenAPI 3.1 规范 + curl/Node 可运行示例。
- 零依赖 Node HTTP 服务、Dockerfile、docker-compose、Render 配置、GitHub Actions。
- `node:test` 测试覆盖优化器、Flux 规范化、API 与资源签名。
- 中英双语 README、架构/提示词/部署/发布文档。
- 演示视觉资产（明确标注非 AI 生成）。

### Security

- HMAC 签名图片代理，HTTPS-only，阻断内网/IP 字面量，不跟随重定向。
- 请求体限制、每 IP 限流、CSP、显式 CORS 白名单。
- 服务端 Key 不下发；临时 Key 仅 sessionStorage。
- `npm run check` 扫描潜在 Key 泄漏。
