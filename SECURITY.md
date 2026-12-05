# Security policy

## Supported versions

| Version | Supported |
| --- | --- |
| 1.x | Yes |

## Reporting a vulnerability

请**不要**在公开 Issue 中提交：

- 真实 Flux Art API Key（`fa_live_...`）
- 可利用的 SSRF/签名绕过细节
- 客户商品图或未公开的品牌素材

请通过仓库维护者的私密联系方式报告（GitHub Security Advisory 优先）。请包含：

- 影响版本 / commit
- 复现步骤
- 影响范围
- 建议修复（如方便）

我们会在合理时间内确认并回复。这个项目是开源工具，不提供漏洞赏金。

## Key 处理

- 服务端 Key 只从 `FLUX_ART_API_KEY` 读取，不返回给前端。
- 浏览器临时 Key 只存 `sessionStorage`，经本地服务端转发；生产部署应设置 `ALLOW_CLIENT_KEY=false`。
- 服务端不记录 Key、完整 prompt 或参考图 URL。
- `.env` 已在 `.gitignore` 中忽略。
- 提交前运行 `npm run check`，会扫描 `fa_live_` 形态的泄漏。

## 图片代理

`/api/assets/:token` 只接受本服务签发的 HMAC 令牌：

- 过期时间（默认 6 小时）
- 仅 HTTPS
- 拒绝 `localhost`、`.local`、IP 字面量
- 不跟随重定向
- 只允许 JPEG/PNG/WebP/GIF/AVIF
- 默认 20 MB 上限

不要在反向代理中把该路径改成任意 URL 代理，也不要关闭签名校验。

## 部署建议

- 使用 HTTPS。
- 公开部署设置 `ALLOW_CLIENT_KEY=false`。
- 设置固定的 `ASSET_TOKEN_SECRET`（多实例必须一致）。
- 使用网关层限流，尤其是多实例部署。
- 不要把应用运行在特权容器或 root 用户下；Dockerfile 已使用 `node` 用户。
- 定期检查 Flux Art 账户的积分与任务记录。

## 合规

项目里的合规检查只是关键词初筛，不是法律意见。广告法、化妆品/食品/医疗器械资质、平台规则与商品真实性由使用者负责。
