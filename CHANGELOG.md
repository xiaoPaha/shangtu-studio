# Changelog

All notable changes to this project will be documented here.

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
