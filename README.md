# 商图工坊 · Shangtu Studio

> 一句卖点，出整套商图。  
> 豆包提示词优化 + Flux Art 出图 + 可编辑海报合成，一个零依赖、可上传 GitHub 的完整系统。

[GitHub 仓库](https://github.com/xiaoPaha/shangtu-studio) · [English README](README.en.md) · [OpenAPI](openapi.yaml) · [可运行示例](examples/) · [Flux Art 官网](https://flux-art.cn)

![商图工坊首页](docs/screenshots/home.webp)

---

## 这是什么

电商团队真正缺的通常不是“再一个生图按钮”，而是一条能把**商品事实**稳定翻译成**可执行画面**的链路。

商图工坊把这条链路拆成四步：

1. **结构化简报 + 可选原图**：商品、卖点、人群、平台、品牌色、画幅、文字方式；也可以上传已有图片并写明“只改什么”。
2. **本地提示词优化**：不调用 LLM，规则引擎生成豆包中文提示词、Flux 英文提示词、负面词、视觉 DNA、分镜脚本、原图修改指令与合规初筛。
3. **Flux Art 出图**：服务端代理 OpenAPI，异步创建任务、轮询结果、签名图片代理；有原图时自动走 `edit` 模式。
4. **海报合成**：用 Canvas 在生成图上叠加准确中文文案，导出 PNG。文字不交给模型“赌”。

它同时是一个**可集成 API**：提示词优化、提示词库、模型目录、任务创建与查询都有 OpenAPI 3.1 定义和可运行示例。

> 本项目与 Flux Art、豆包/字节跳动无官方隶属关系。Flux Art API 的可用模型、参数、价格与计划权益以官网当前说明为准。

---

## 功能

| 模块 | 说明 |
| --- | --- |
| 5 类电商工作流 | 白底合规图、促销主图、场景融合、系列一致性、详情页全流程 |
| 40 条双语提示词库 | 白底、促销、场景、系列、详情页、行业模板、布光构图、豆包技巧 |
| 玩具品类 | 积木、毛绒、手办、模型；独立的材质、场景、光向与安全合规预设 |
| 原图修改 | 上传 JPG/PNG/WebP，选择只换背景/换场景/改光线/改色/局部替换/自定义，自动写成双语 edit 指令 |
| 豆包优化 | 中文自然语言提示词 + 系统设定 + 用户消息 + 4 条追问模板 |
| Flux 优化 | 英文商业摄影提示词 + 负面词 + 推荐画幅/尺寸/模型 |
| 视觉 DNA | 固定色盘、光向、色温、镜头、背景、道具、版式锚点 |
| 分镜脚本 | 系列 3 帧 / 详情页 6 屏，每屏可单独出图 |
| 合规初筛 | 绝对化用语、医疗化功效、食品/母婴/玩具高风险宣称、数字依据等 |
| Flux Art 集成 | 模型目录、创建任务、轮询、错误映射、幂等键、edit 参考图 |
| 原图上传 | 服务端内存存储、类型/魔数校验、短期不可猜测 URL、自动判断能否交给 Flux Art |
| 品牌色多选 | 24 个精选色 + 自定义 HEX，支持 1–8 个颜色；应用后同步到品牌色字段、提示词与策略色盘 |
| 海报合成器 | 4 种版式、浅色/深色字、强调色、字号、PNG 导出 |
| OpenAPI | 3.1 规范 + curl / Node 示例，提示词优化无需 Key |
| 可部署 | 零运行时依赖、Dockerfile、docker-compose、健康检查、CI |

### 工作流

| 工作流 | 默认画幅 | 适合 | 核心约束 |
| --- | --- | --- | --- |
| 白底合规图 | 1:1 | 平台首图、SKU 建档 | 纯白无缝、无道具、无文字、结构准确 |
| 促销主图 | 1:1 | 大促、上新、直播封面 | 色块背景、35% 文案区、价格层级 |
| 场景融合 | 4:3 / 3:4 | 第二张主图、种草、品牌故事 | 自然光、真实使用动作、生活痕迹 |
| 系列一致性 | 1:1 × 3 | 战役视觉、SKU 变体、详情页 | 同一段视觉 DNA、同一光向、镜头高度 |
| 详情页全流程 | 3:4 × 6 | 首屏到规格收口 | 6 个模块、统一版式锚点、按决策顺序 |

### 玩具品类

玩具/潮玩不只是换了材质：系统会切换到明亮的柔光、准确色彩、圆角与安全提示，并避免“益智”“提高智力”“绝对安全”这类需要证据的宣称。示例简报包含木制叠叠乐，品类会同步影响提示词、策略预览、合规提示和默认风格。

### 原图修改 / Image edit

工作台顶部有一个「已有图片 · 原图修改」区：

1. 拖入或点击上传已有图片（JPG / PNG / WebP，≤10MB）。
2. 选择修改方式：只换背景、换场景、改光线/氛围、改主色调、局部替换或自定义。
3. 系统把修改要求写成中文提示词和英文 `IMAGE EDIT` 段，并自动带入负面词（“改变未指定区域”“重新设计商品”等）。
4. 生成时使用 Flux Art 的 `edit` 模式，把原图放进 `image_urls`。

![原图修改与 edit 就绪检查](docs/screenshots/edit.webp)

**Flux Art 只能读取公网 HTTPS 图片。** 上传后服务端会给出一个短期不可猜测地址：

- 如果部署在公网 HTTPS，或设置了 `PUBLIC_BASE_URL`，上传即可直接用于出图。
- 本地 `http://127.0.0.1` 只有预览，Flux Art 访问不到；界面会明确提示，并阻止直接提交 edit 任务。此时可以：
  - 把应用部署到公网 / Cloudflare Tunnel 后设置 `PUBLIC_BASE_URL`；
  - 或者把已有图片放到你自己的公网 CDN，填入「公网原图 URL」；
  - 或者复制优化后的提示词，到 Flux Art 网页版手动上传原图。
- 上传文件只存在服务端内存，默认 1 小时后过期，不写入磁盘或 Git。

---

## 界面

### 提示词工作台

![提示词工作台](docs/screenshots/studio.webp)

> 表单默认留空，`例：...` 只作为输入框内的占位提示，不会提交。点击「美妆 / 3C / 玩具 / 食品」示例按钮时才会真正填入示例简报。

### 品牌色多选

「品牌色」字段右侧新增「选色」按钮。打开后可以从 24 个精选色里点选一种或多种颜色，也可以用系统取色器或输入 HEX 添加自定义色；支持去重、单个移除、最多 8 个颜色。

应用后会写回 `#0E5B4F, #FF5A36, ...` 这样的品牌色字段，并立即同步到提示词和右侧策略色盘。取消或关闭弹窗不会修改原字段。

![品牌色多选器](docs/screenshots/color-picker.webp)

### 优化结果与出图工坊

![优化结果](docs/screenshots/output.webp)

### 海报合成器

![海报合成器](docs/screenshots/composer.webp)

### 提示词库

![提示词库](docs/screenshots/library.webp)

---

## 快速开始

### 环境

- Node.js **20.11+**
- 无 npm 依赖、无构建步骤
- 一个 Flux Art API Key（只有“真实出图”需要）

### 启动

```bash
git clone https://github.com/xiaoPaha/shangtu-studio.git
cd shangtu-studio
npm start
```

打开 `http://127.0.0.1:8787`。如果端口被占用：

```bash
PORT=8790 APP_ORIGIN=http://127.0.0.1:8790 npm start
```

PowerShell：

```powershell
$env:PORT='8790'; $env:APP_ORIGIN='http://127.0.0.1:8790'; npm start
```

没有 Key 也能完整体验：示范简报、提示词优化、评分、合规初筛、提示词库、分镜脚本、演示图海报合成。

### 配置 Flux Art

1. 打开 [Flux Art 官网](https://flux-art.cn) → 控制台 → [API Key 管理](https://flux-art.net/zh/openapi/api-key)。
2. 创建 `fa_live_...` Key（是否需要付费计划以官网当前权益为准）。
3. 推荐写入服务端 `.env`：

```bash
cp .env.example .env
# 编辑 .env
FLUX_ART_API_KEY=fa_live_你的真实Key
```

4. 重启 `npm start`。

也可以直接点页面右上角「连接 Flux Art」，把临时 Key 存进当前浏览器 **sessionStorage**。Key 会经本地服务端转发，不会写进项目文件；生产环境建议关闭 `ALLOW_CLIENT_KEY`。

如果要让「上传原图 → 修改」在本地也能直接出图，需要让 Flux Art 能从公网读取这张图。部署到公网 HTTPS 后设置：

```bash
PUBLIC_BASE_URL=https://studio.example.com
```

本地可以用 Cloudflare Tunnel 之类的 HTTPS 临时隧道，把 `PUBLIC_BASE_URL` 指向隧道地址；详见 [部署文档](docs/deployment.md#image-edit)。没有公网地址时，上传仍可预览、可生成提示词，但出图工坊会阻止直接提交。

> 不要在前端代码、截图、Issue 或 Git 提交里放真实 Key。`.env` 已被 `.gitignore` 忽略。

---

## 使用流程

1. **填简报**：商品名、品类（含玩具）、平台、卖点、人群、活动、品牌色（可打开选色器多选）。
2. **可选上传原图**：拖入已有图片，选修改方式并写清“只改什么”。
3. **选工作流**：白底 / 促销 / 场景 / 系列 / 详情页。
4. **优化**：得到豆包中文、Flux 英文、负面词、豆包指令、原图修改段、结构 JSON。
5. **检查**：Brief Score、合规提示、视觉 DNA、优化建议、edit 是否就绪。
6. **出图**：连接 Flux Art，选择模型、画幅、尺寸；用英文或中文提示词创建任务。
7. **合成**：生成完成后点「合成海报」，叠加准确文案，下载 PNG。
8. **延展**：系列/详情页逐张生成；或把已生成图的公网 HTTPS 地址设为参考图，用 `edit` 模式做更强一致性。

---

## 提示词是怎么生成的

引擎是确定性的，位于 `src/optimizer/`。它不调用 LLM，因此没有额外成本，也能在测试里稳定复现。

一条提示词由这些层组成：

```text
商品锁定
  ├─ 外形 / 比例 / 颜色 / 材质
  ├─ logo 位置 / 包装文字 / 不增加不存在的配件
卖点转译
  ├─ 中文卖点 → 可见线索（水珠、微距、使用动作、尺度…）
  ├─ 英文卖点 → 保守功效词库 / 用户补充
画面系统
  ├─ 场景 + 道具 + 构图 + 镜头 + 光向 + 色温
  ├─ 艺术方向（极简高级 / 活力促销 / 科技未来…）
文字策略
  ├─ 后期叠加：留干净文案区，不生成字
  ├─ 画面内生成：逐字给出，提醒人工校对
  └─ 无文字：只保留商品真实印刷
输出
  ├─ 画幅 / 尺寸 / 质量
  ├─ 负面词
  └─ 系列视觉 DNA（多帧时重复）
```

中文面向豆包，使用自然、可执行的现代汉语；英文面向 Flux Art 的模型，使用商业摄影语言而不是逐字直译。

示例（节选）：

```text
【商品锁定】严格保持「轻氧玻尿酸精华液」的真实外形、比例、颜色、材质、
logo 位置与包装文字；不改变结构，不增加不存在的配件、赠品或版本。

【卖点转译】用可见的画面线索表达这些卖点：48 小时长效保湿；5 重玻尿酸复配；
敏感肌友好。重点线索：细密水珠、饱满反光、水润质地。不要凭空添加数据、
认证、奖章或效果对比。
```

```text
PRODUCT LOCK: Preserve the exact shape, scale, colour, material, logo placement
and packaging copy of AQUALITE Hydrating Serum. Do not redesign it or add parts,
gifts or variants that do not exist.

SUBJECT & BENEFITS: Make these benefits visible: 48-hour lasting hydration;
five-weight hyaluronic complex; sensitive-skin friendly...
```

### 系列一致性

“保持一致”不是指令。系统会为系列/详情页重复以下可执行约束：

- 固定色彩系统（HEX / 色名）
- 固定主光方向、色温与阴影硬度
- 固定相机高度、镜头与光圈
- 固定背景材质与道具家族
- 固定 logo、包装文字与商品结构
- 固定版式锚点（角标、标题、安全边）

并给出操作顺序：先生成 01 → 验收商品 → 把通过的图作为 `edit` 参考图 → 只改变景别/动作 → 统一后期叠字。

---

## API

完整规范：[`openapi.yaml`](openapi.yaml)。  
无需 Key 的可运行示例：

```bash
node examples/openapi-demo.mjs
```

核心端点：

| Method | Path | 作用 |
| --- | --- | --- |
| POST | `/api/optimize` | 商品简报 → 双语提示词、分镜、评分、合规初筛 |
| GET | `/api/meta` | 工作流、品类、风格、平台、示例简报 |
| GET | `/api/library` | 40 条双语提示词；支持 `category` / `q` |
| POST | `/api/uploads` | 上传已有图片（base64），返回预览与可选公网地址 |
| GET | `/api/uploads/:token` | 读取短期上传图片（公开不可猜测 URL） |
| GET | `/api/flux/models` | 代理读取 Flux Art 实时模型目录 |
| POST | `/api/flux/generate` | 创建图片任务（服务端处理幂等键） |
| GET | `/api/flux/tasks/:id` | 轮询并返回签名代理图片 |
| GET | `/api/assets/:token` | HMAC 签名图片代理 |

### curl：只优化，不出图

```bash
curl -X POST http://127.0.0.1:8787/api/optimize \
  -H "Content-Type: application/json" \
  --data-binary @examples/sample-brief.json
```

### curl：创建 Flux Art 任务

```bash
curl -X POST http://127.0.0.1:8787/api/flux/generate \
  -H "Content-Type: application/json" \
  -d '{
    "model": "gpt-image-2.6-flare",
    "mode": "generate",
    "prompt": "A premium serum on a deep green geometric set, soft key light, 85mm, clean copy space on the left.",
    "aspectRatio": "1:1",
    "size": "1K"
  }'
```

Flux Art 的任务是异步的：

```text
POST /images/generations → 202/201 · data.id
GET  /tasks/{task_id}    → succeeded · output
```

服务端会校验/生成 `Idempotency-Key`、限制参考图必须为 HTTPS、把上游错误和 `request_id` 原样映射给前端。

### 直接测试 Flux Art

```bash
export FLUX_ART_API_KEY="fa_live_..."
node examples/flux-art-smoke.mjs            # 只读模型目录，不花积分
node examples/flux-art-smoke.mjs --generate # 生成 1 张 1K 测试图，会扣积分
```

---

## 项目结构

```text
.
├─ server.mjs                 # 零依赖 HTTP 服务：静态资源 + JSON API + 图片代理
├─ src/
│  ├─ optimizer/
│  │  ├─ index.mjs             # 优化引擎、提示词组装、评分、合规
│  │  └─ data/                 # 品类、风格、平台、工作流、词库
│  ├─ flux.mjs                 # Flux Art 客户端、错误映射、任务规范化
│  ├─ uploads.mjs              # 原图上传：魔数校验、内存存储、公网 URL
│  ├─ assets.mjs               # HMAC 签名 + 安全图片代理
│  ├─ config.mjs               # .env 读取与公开配置
│  └─ http.mjs                 # JSON、限流、安全头、静态响应
├─ public/                     # 原生 HTML / CSS / ES Modules，无构建步骤
├─ data/prompt-library.json    # 40 条中英双语提示词
├─ examples/                   # 可运行 Node / curl 示例
├─ test/                       # node:test：优化器、Flux 规范化、API
├─ docs/                       # 架构、提示词指南、部署、GitHub 发布
├─ openapi.yaml                # OpenAPI 3.1
├─ Dockerfile
└─ .github/workflows/ci.yml
```

### 数据流

```text
Browser form
   │  POST /api/optimize
   ▼
src/optimizer  ──►  zh prompt + en prompt + negative + DNA + plan + score
   │
   │  POST /api/flux/generate (server-side key; with optional uploaded image)
   ▼
Flux Art /images/generations  ──►  task id
   │                                  │
   │  GET /api/flux/tasks/:id ◄───────┘
   ▼
signed /api/assets/:token  ──►  browser canvas composer  ──►  PNG
```

---

## 安全设计

- **服务端 Key**：`.env` 的 `FLUX_ART_API_KEY` 不返回给浏览器，不写日志。
- **临时 Key**：只存 sessionStorage，经本地服务端转发；可用 `ALLOW_CLIENT_KEY=false` 禁用。
- **图片代理**：使用 HMAC-SHA256 签名 + 过期时间；只允许 HTTPS、拒绝内网/IP 字面量、限制大小与类型、不跟随重定向。
- **原图上传**：只接受 JPEG/PNG/WebP，校验文件魔数；存内存不落盘，默认 1 小时过期、总量上限 64MB；公网地址不可猜测但**不是私密存储**，敏感商品图请自行评估是否上传。
- **幂等**：创建任务使用 `Idempotency-Key`；服务端保留客户端提供的键用于安全重试。
- **请求体限制**：默认 2 MB；提示词 ≤ 8000 字符；参考图 ≤ 14 张。
- **限流**：默认 120 请求/分钟/IP（`RATE_LIMIT_PER_MIN`）。
- **CSP / nosniff / frame-ancestors**：默认不下发宽松跨域头，`CORS_ORIGINS` 显式白名单。
- **提交前**：`.gitignore` 忽略 `.env`；`npm run check` 会扫描 `fa_live_` 形态的泄漏。

> 自动合规初筛只覆盖常见风险词，不构成法律意见；商品准确性、资质、价格与平台规则必须人工复核。

---

## 测试与检查

```bash
npm test          # node:test：优化器 / Flux / API / 签名安全
npm run check     # 数据完整性、必需文件、密钥泄漏扫描
node examples/openapi-demo.mjs
```

CI 在 `.github/workflows/ci.yml` 中运行 Node 20/22 测试，并验证服务启动与 OpenAPI 可访问。

---

## 部署

> **GitHub Pages 不适合完整系统。** Pages 只能托管静态文件，不能运行 `server.mjs`、`/api/*`、原图上传或 Flux Art 服务端代理。把 `public/` 单独放上 Pages 时，页面能显示，但初始化会请求 `/api/meta` 并失败。完整应用请用下面的 Docker / Node 托管方案；Pages 只适合放文档或截图。

### Docker

```bash
cp .env.example .env
# 填入 FLUX_ART_API_KEY，或留空由浏览器临时 Key
docker compose up --build
```

访问 `http://127.0.0.1:8787`。

### Render / Railway / Fly.io

- Build command：`npm install`（实际无依赖，可留空）
- Start command：`npm start`
- 环境变量：
  - `FLUX_ART_API_KEY`（推荐）
  - `HOST=0.0.0.0`
  - `PORT`（平台通常自动注入）
  - `APP_ORIGIN=https://你的域名`
  - `ALLOW_CLIENT_KEY=false`（公开部署建议）
- 健康检查：`/api/health`

更多见 [`docs/deployment.md`](docs/deployment.md)。

---

## 上传到 GitHub

已发布到 **[xiaoPaha/shangtu-studio](https://github.com/xiaoPaha/shangtu-studio)**，包含 MIT License、`.gitignore`、`.env.example`、CI、Docker、OpenAPI、截图与测试。

后续更新：

```bash
git add .
git commit -m "docs: update"
git push origin main
git push origin --tags
```

详细检查清单见 [`docs/github-publish.md`](docs/github-publish.md)。

---

## 已知边界

- **中文文字**：图片模型仍可能错字、漏字、变形。商业交付首选“生成无字画面 + 海报合成器叠字”。
- **商品准确性**：AI 不会自动知道真实商品的包装细节。白底/编辑场景建议使用参考图，并人工核对颜色、材质、logo 与比例。
- **本地原图修改**：Flux Art 需要公网 HTTPS 原图。localhost 上传只能预览和生成提示词，必须配置 `PUBLIC_BASE_URL`、部署到公网或提供已有公网图片 URL 才能真正 edit 出图。
- **Flux Art 规格**：模型、参数、价格、并发与会员权益会变化，以 [Flux Art OpenAPI 文档](https://flux-art.net/zh/openapi/reference) 和 `/models` 实时目录为准。
- **合规**：系统只做初筛；广告法、食品/化妆品/医疗器械与平台规则需要专业审核。
- **演示图**：`public/assets/demo-*.svg` 是手绘示意资产，不是 AI 生成结果；页面上已标注。

---

## License

[MIT](LICENSE)

Flux Art、GPT Image、Seedream、Nano Banana、豆包等名称与商标归各自权利人所有。本项目不包含任何官方授权或背书。
