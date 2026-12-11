# 上传到 GitHub / Publish checklist

这个目录已经按“可直接公开”的标准准备。发布前按下面检查一遍。

## 1. 发布前检查

```bash
npm test
npm run check
```

确认：

- [ ] `npm test` 全部通过。
- [ ] `npm run check` 没有发现密钥或数据问题。
- [ ] `.env` 没有被 `git add`（`.gitignore` 已排除）。
- [ ] `README.md` 与 `package.json` 中的仓库地址已指向 `xiaoPaha/shangtu-studio`。
- [ ] `docs/screenshots` 中的截图不含真实 Key、客户隐私或未授权商品。
- [ ] `data/prompt-library.json` 里的模板没有复制第三方受版权保护的长文。
- [ ] 你同意以 MIT License 发布。

## 2. 初始化仓库

```bash
git init
git add .
git status
```

在 `git status` 里确认 **没有 `.env`**，再提交：

```bash
git commit -m "feat: Shangtu Studio v1.1"
git branch -M main
```

## 3. 创建远程仓库

当前仓库已经发布到 [xiaoPaha/shangtu-studio](https://github.com/xiaoPaha/shangtu-studio)。如果你在 fork 或新账号下重新发布，先在 GitHub 新建空仓库（不要勾选 README / License），然后：

```bash
git remote add origin https://github.com/xiaoPaha/shangtu-studio.git
git push -u origin main --tags
```

如果使用 SSH：

```bash
git remote add origin git@github.com:xiaoPaha/shangtu-studio.git
git push -u origin main --tags
```

## 4. GitHub Pages 说明

**不要为本项目开启 GitHub Pages 作为应用入口。** 这个应用有 Node 服务端、原图上传和 Flux Art 代理；Pages 只能托管静态文件，`/api/*` 会全部 404。  
可以另建一个纯文档 Pages 站点，但完整应用请部署到 Render/Railway/Fly/Docker，或自建 Node 服务器。

当前仓库**没有开启 Pages**；`https://xiaoPaha.github.io/shangtu-studio/` 返回 404 是预期结果。

## 5. 仓库设置建议

- **About**：`Doubao prompt optimizer + Flux Art e-commerce image studio. 中英双语 / 5 workflows / OpenAPI.`
- **Topics**：`ecommerce`, `ai-image`, `prompt-engineering`, `doubao`, `flux-art`, `openapi`, `nodejs`, `bilingual`.
- **Website**：部署后的地址。
- **Social preview**：使用 `docs/screenshots/social-preview.png`（1280×640）。
- **Actions**：确认 `.github/workflows/ci.yml` 在第一次 push 后通过。
- **Security**：开启 Dependabot alerts（项目无依赖，仍建议开 secret scanning / push protection）。
- **Issues**：可以开启 Discussions 收集提示词模板。

## 6. Secrets

本项目**不需要**任何 GitHub Actions secret 就能跑测试与构建。不要添加 `FLUX_ART_API_KEY` 到 Actions；CI 不调用真实出图。

如果以后添加“真实生成集成测试”，务必：

- 用 GitHub Environment + required reviewers 保护 secret。
- 只在小范围手动触发。
- 不把生成图片的签名 URL 写进日志。
- 不在 PR 的 fork 中运行带 secret 的 workflow。

## 7. 可选：发布 Release

```bash
git tag -a v1.1.3 -m "Shangtu Studio v1.1.3"
git push origin v1.1.3
```

在 GitHub Releases 里附上：

- 变更说明（见 `CHANGELOG.md`）。
- 首页截图。
- 已知限制。
- Flux Art API 文档链接。

## 8. 部署后回填

部署成功后，把线上地址补充到：

- README 顶部链接
- GitHub About / Website
- `openapi.yaml` 的 `servers`（可选，保留 localhost 也可以）
- `examples/README.md` 的 `BASE_URL` 示例
