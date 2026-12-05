# 架构 / Architecture

## 目标

- 一个命令启动，零运行时依赖。
- 提示词优化完全本地、确定性、可测试。
- 出图密钥只在服务端；图片可安全地进入 Canvas。
- 数据与引擎分离，方便扩展行业模板和提示词库。
- 可被浏览器、curl、Node 脚本或其他系统调用。

## 目录

```text
server.mjs                 HTTP 入口：静态资源、JSON API、图片代理、健康检查
src/config.mjs             .env 读取、端口/密钥/CORS/限流配置
src/http.mjs               JSON 读取、安全头、限流、gzip 静态响应
src/optimizer/
  index.mjs                优化主流程：规范化 → 文案 → 提示词 → 评分 → 合规
  compliance.mjs           风险词规则与免责声明
  data/categories.mjs      12 个品类视觉预设
  data/styles.mjs          8 套艺术方向
  data/platforms.mjs       6 个平台约定
  data/workflows.mjs       5 套工作流与 14 个分镜脚本
  data/lexicon.mjs         功效词英译、文案句、活动识别
src/flux.mjs               Flux Art 客户端、错误映射、任务/模型规范化
src/uploads.mjs            原图上传：magic-byte 校验、内存存储、短期公网 URL
src/assets.mjs             HMAC 签名、URL 校验、受限图片抓取
src/model-catalog.mjs      无 Key 时的内置模型推荐
src/demo-briefs.mjs        三个可一键载入的示例简报
data/prompt-library.json   40 条双语提示词
public/                    原生前端（无构建）
  app.js                   状态、表单、优化、出图、提示词库
  js/composer.js           Canvas 海报合成
  js/api.js                同源 API 封装、会话 Key
  js/utils.js              转义、复制、下载、格式化
openapi.yaml               OpenAPI 3.1
examples/                  可运行示例
test/                      node:test
```

## 提示词优化流程

```text
POST /api/optimize
  → normalizeBrief      校验商品名、工作流、画幅、参考图 HTTPS
  → buildCopy            中英文文案（活动 → 角标/标题/CTA）
  → buildCopyForLanguage 双语文案变体
  → translateBenefits    用户英文卖点优先；否则保守词库
  → normalizeArtDirection 场景/道具/光/色/镜头
  → buildNegative        基础 + 工作流 + 自定义
  → buildVisualCues      卖点 → 可见线索
  → workflow.scripts.map buildPlan
       → 视觉 DNA（系列/详情）
       → 商品锁定
       → 原图修改段（editInstruction / referenceUrl）
       → 文案块（overlay / in-image / none）
       → 中英双语提示词
  → reviewCompliance     风险词 + 平台/文字提示
  → scoreBrief           完整度/清晰度/品牌匹配/合规
  → buildConsistency     锚点 + 操作协议
  → buildSystemPrompt    豆包系统设定
  → buildDoubaoMessage   豆包用户消息
  → structuredJson       结构化输出
```

优化器没有网络调用，因此：

- 单元测试可以断言具体字符串。
- 同一输入输出稳定（除 `generatedAt`）。
- 可以离线批量预生成提示词。

## 原图上传与 edit

```text
Browser file
  → FileReader data URL
  → POST /api/uploads { filename, mimeType, dataUrl }
      → decodeImageDataUrl   大小 + base64 + magic bytes
      → UploadStore.add      token + 内存 + TTL + 总量淘汰
      → previewUrl `/api/uploads/<token>`
      → publicUrl 仅当 PUBLIC_BASE_URL 是 https
  → UI 预览 / 写入 referenceUrl / editInstruction
  → POST /api/optimize
      → buildPlan 生成“原图修改”段，recommended.mode=edit
      → edit.ready = 是否有公网原图
  → POST /api/flux/generate
      → mode=edit + image_urls=[publicUrl]
      → Flux Art 读取公网图片
```

本地 `http://127.0.0.1` 的图片 Flux Art 访问不到；UI 会显示 `edit.ready=false`，并阻止直接提交。生产环境应配置 `PUBLIC_BASE_URL`，或者让用户提供已有公网 HTTPS 图片。

上传存储是内存的：不写磁盘、重启丢失、默认 1 小时过期。多实例部署需要 sticky session 或共享存储；当前版本没有内置共享存储。

## 出图流程

```text
Browser
  POST /api/flux/generate
    → resolveFluxKey       X-Flux-Key 或服务端 FLUX_ART_API_KEY
    → normalizeGenerateBody 校验 model/prompt/mode/imageUrls/size
    → fluxRequest          POST /openapi/v1/images/generations
    → normalizeTask        容错读取 data.id / data.status / output
    → withProxies          为每个输出 URL 生成 HMAC 代理
  202 { task }
  ↓
  GET /api/flux/tasks/:id  （渐进间隔）
    → fluxRequest          GET /openapi/v1/tasks/{id}
    → normalizeTask
    → signed proxy URLs
  ↓
  GET /api/assets/:token
    → verifyAssetToken     HMAC + 过期 + HTTPS + 非内网
    → fetchImage           限类型/大小/超时/不跟随重定向
    → 返回 raster bytes
```

### 为什么需要图片代理

- Flux Art 输出 CDN 通常不允许浏览器跨域读取像素。
- Canvas 合成需要同源图片，否则 `toBlob()` 会因 tainted canvas 失败。
- 代理还解决了下载文件名和 CORS 问题。

### 幂等与重试

- 新任务必须使用新的 `Idempotency-Key`；相同请求超时/5xx 重试才复用。
- 服务端接受客户端生成的键（8–128 字符），否则生成 UUID。
- `fluxRequest` 对网络错误/5xx 只重试一次，且复用原键。
- 任务读取限流 120 次/分钟；前端遇到 429 会延长轮询间隔。

## 安全边界

| 风险 | 处理 |
| --- | --- |
| Key 泄露 | 服务端 env 优先；临时 Key 不落盘；不写日志；`.gitignore` |
| SSRF | 图片代理只接受 HMAC 签名 URL；HTTPS；拒绝 IP 字面量/内网域名；不跟随重定向 |
| 大图耗尽 | Content-Length + 流式读取上限（默认 20 MB） |
| 内容类型绕过 | 白名单 `image/jpeg/png/webp/gif/avif` |
| 请求体攻击 | 默认 2 MB 限制 |
| 滥用 | 每 IP 120 请求/分钟；可调 |
| XSS | 前端所有动态文本转义；CSP；无内联脚本 |
| 路径穿越 | 静态文件解析后校验前缀 |
| 跨域 | 默认不开放；`CORS_ORIGINS` 显式白名单 |
| 上传滥用 | 类型/魔数校验、单文件与总量上限、TTL、不可猜测 token；公网可见需用户知情 |

## 扩展点

### 新增品类

编辑 `src/optimizer/data/categories.mjs`，补齐中英双语的材质、场景、道具、光、镜头、合规提示。运行测试。

### 新增风格

编辑 `src/optimizer/data/styles.mjs`；前端会自动从 `/api/meta` 读取，无需改 HTML。

### 新增工作流

1. 在 `src/optimizer/data/workflows.mjs` 添加工作流与 `scripts[]`。
2. 在 `src/optimizer/index.mjs` 的 `COPY_ZONE`、`planCopyForRole` 中补充文案/分镜逻辑（如需要）。
3. 更新测试与 README。

工作流脚本只存“角色/场景/构图/目的”，具体提示词由引擎统一组装，避免 40 份不一致的手写模板。

### 接入其他图片 API

`src/flux.mjs` 是唯一的 Flux Art 适配层。可以新增 `src/provider-x.mjs`，在 `server.mjs` 增加 `/api/provider-x/*`，保持前端通过同源代理调用。不要把供应商 Key 下发到浏览器。
