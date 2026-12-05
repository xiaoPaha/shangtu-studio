# Contributing

谢谢你对商图工坊感兴趣。这个项目刻意保持**零运行时依赖、零构建步骤**：改完文件，`npm start` 就能看到结果。

## 开发

```bash
npm start        # http://127.0.0.1:8787
npm test
npm run check
```

Node.js 20.11+。

## 提交前

- [ ] `npm test` 通过。
- [ ] `npm run check` 通过。
- [ ] 没有把 `.env`、真实 Key、客户商品图或未授权素材加入暂存区。
- [ ] 新增提示词是原创或已获授权。
- [ ] 涉及 UI 的改动在桌面（≥1280px）和移动（390px）都检查过。
- [ ] 涉及提示词的改动说明了它解决的具体失败模式（例如“中文文字总被切成两行”）。

## 新增/修改提示词

数据文件：`data/prompt-library.json`

必须字段见 [`docs/prompt-guide.md`](docs/prompt-guide.md#8-扩展提示词库)。每条提示词需要：

- 中文与英文版本意思一致，但英文是母语级表达，不是逐字直译。
- 明确的商品锁定、构图/镜头/光线，不堆“高级感”。
- 负面词不是简单重复提示词。
- `tipZh` 说明一个可迁移的经验，而不是复述提示词。

## 新增品类 / 风格 / 工作流

- 品类：`src/optimizer/data/categories.mjs`
- 风格：`src/optimizer/data/styles.mjs`
- 平台：`src/optimizer/data/platforms.mjs`
- 工作流：`src/optimizer/data/workflows.mjs` + `src/optimizer/index.mjs` 的文案/区域逻辑

所有用户可见文案需要中英双语；所有提示词必须有明确约束，而不是形容词集合。

## 代码风格

- ES Modules，使用单引号、分号、2 空格缩进。
- 浏览器端不引入框架；DOM 动态内容必须走 `escapeHtml` 或 `textContent`。
- 服务端不把上游原始响应直接透传给浏览器；先规范化。
- 不记录 Key、完整 prompt 或用户上传 URL。
- 安全相关改动（签名、URL 校验、限流、CORS）必须附带测试。

## Pull Request

请包含：

1. 解决了什么问题（用户视角）。
2. 截图或示例输出（提示词改动请给前后对比）。
3. 测试命令与结果。
4. 是否有 API/数据格式变更。

## 安全

不要在 Issue/PR 里贴真实 API Key。发现安全问题请按 [`SECURITY.md`](SECURITY.md) 私下报告。
