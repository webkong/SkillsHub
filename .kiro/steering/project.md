---
inclusion: always
---

## 项目概览

SkillsHub — AI Agent Skills 市场平台，提供 Skill 的发现、安装、管理功能。

## 技术栈

- Next.js 14 (App Router) + React 18 + TypeScript 5
- Prisma 6 + PostgreSQL (含 pgvector 扩展)
- NextAuth v5 (beta) 认证
- Redis (ioredis) 缓存
- Tailwind CSS 3 + tailwindcss-animate
- OpenAI SDK (AI 推荐)
- pnpm 9 包管理

## 项目结构

```
app/           → Next.js App Router 页面与 API 路由
  api/         → REST API (admin/scrape, ai, auth, cli, search, rankings, subscriptions)
  auth/        → 登录/注册页面
  categories/  → 分类浏览
  dashboard/   → 用户面板 (收藏/订阅/爬取管理)
  skills/      → Skill 详情 ([author]/[slug])
  stacks/      → Skill Stack 组合
  publish/     → Skill 发布/编辑
  rankings/    → 排行榜
  search/      → 搜索
components/    → 共享 UI 组件
lib/           → 核心业务逻辑
  actions/     → Server Actions (category, favorite, publish, rating, stack, subscription, version 等)
  scraper/     → 爬虫引擎 (adapters, queue, rate-limiter, deduplicator, merge, github-sync)
  ai.ts        → OpenAI 集成
  auth.ts      → NextAuth 配置
  db.ts        → Prisma 客户端
  redis.ts     → Redis 客户端
  search.ts    → 搜索逻辑
  security.ts  → 安全扫描
  validators.ts → 数据校验
cli/           → 独立 CLI 工具 (install, uninstall, list, update, install-stack)
prisma/        → Schema 与 Seed
```

## 数据模型要点

- User → Skill, Rating, Favorite, Subscription, ProMembership, TeamMember
- Skill → SkillVersion, SecurityReport, StackItem, 含 pgvector embedding
- Category 自引用树结构 (parentId)
- ScrapedSkill 独立于 Skill，通过爬虫采集，SkillContent 按需拉取 GitHub 内容
- Agent 平台表 (CLAUDE/CODEX/GEMINI/COPILOT/CUSTOM)

## 开发命令

- `pnpm dev` — 启动开发服务器
- `pnpm build` — 构建
- `pnpm lint` — ESLint 检查
- `npx prisma db push` — 同步 Schema
- `npx prisma db seed` — 填充种子数据
- CLI 构建: `cd cli && npm run build`

## 多语言 (i18n)

- 纯客户端方案：React Context + localStorage，不改路由结构
- 支持语言：zh (中文) / en (English)，默认根据浏览器语言自动选择，用户切换后持久化到 localStorage
- SEO metadata 默认英语，html lang 默认 en
- 核心文件：`lib/i18n/types.ts` (类型), `lib/i18n/zh.ts` / `lib/i18n/en.ts` (翻译字典), `lib/i18n/context.tsx` (Provider + useI18n hook)
- 语言切换组件：`components/language-switcher.tsx`，集成在 Navbar 中
- 客户端组件通过 `useI18n()` 获取 `t` 对象访问翻译文本
- 服务端组件 (Server Components) 中的中文文本暂未国际化（需要不同方案）
