# 开源迭代 TODO

## P0 — 必须（开源前完成）

- [x] **1. GitHub Actions CI** — 添加 `.github/workflows/ci.yml`：lint → build → vitest run，PR 和 push 触发
- [x] **2. CLI 发布到 npm** — 确认 `tsconfig.json` 输出正确，添加 repository/homepage/devDependencies
- [x] **3. CHANGELOG.md** — 初始化版本记录，基于 Keep a Changelog 格式
- [x] **4. 清理硬编码** — `cli/config.ts` 默认 apiUrl 改为 `https://skillshub.dev`，支持 `SKILLSHUB_API_URL` 环境变量覆盖
- [x] **5. GitHub Token 爬虫安全** — 确认仅服务端使用，`.env.example` 已添加 `GITHUB_TOKENS` 说明

## P1 — 重要（开源后第一轮迭代）

- [x] **6. CLI install 完整性验证** — 安装完成后校验文件数量和 SKILL.md 存在性
- [x] **7. CLI 离线 fallback** — API 不可用时区分 404 和网络错误，提供清晰提示
- [x] **8. Tencent 适配器补 githubUrl** — 从 `homepage` 和 `source` 字段提取 GitHub URL
- [x] **9. SkillsMP 适配器 githubUrl 准确性** — 移除不准确的 slug 推断，留给 github-sync 补全
- [x] **10. Docker 镜像发布** — 添加 `.github/workflows/docker-publish.yml`，tag 触发发布到 GHCR
- [x] **11. CODEOWNERS** — 添加 `.github/CODEOWNERS` 指定核心模块 reviewer
- [x] **12. API 文档** — 添加 `docs/API.md`，记录 REST API 接口规范

## P2 — 增强（后续迭代）

- [x] **13. CLI install 支持 content 模式** — 没有 githubUrl 时 API 返回 content，CLI 直接写入 SKILL.md
- [x] **14. CLI install 进度条** — tarball 显示大小，Contents API 显示文件计数
- [x] **15. E2E 测试** — Playwright E2E 覆盖 auth、browse、install API
- [x] **16. 代码覆盖率** — vitest v8 coverage + CI 上报 Codecov
- [x] **17. Release 自动化** — `.github/workflows/release.yml`：tag → npm publish + GitHub Release
- [x] **18. Skill 签名验证** — `lib/skill-integrity.ts` HMAC-SHA256 签名和验证
- [x] **19. Rate Limit 文档** — `docs/API.md` 详细记录各端点限流策略
- [x] **20. Plugin 适配器接口** — `lib/scraper/adapter-registry.ts` 注册表模式，支持社区贡献

## P3 — 长期规划

- [ ] **21. CLI 自动更新** — `sklhub self-update` 或 npm update 提示
- [ ] **22. Skill 依赖解析** — 支持 skill 声明依赖，安装时自动解析依赖树
- [ ] **23. 私有 Registry** — 企业私有实例，CLI 支持多 registry
- [ ] **24. Webhook 通知** — skill 更新时通知订阅者
- [ ] **25. 贡献者统计** — 首页展示贡献者列表
