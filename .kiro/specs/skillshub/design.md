# SkillsHub 技术设计文档

## 概述

SkillsHub 是一个 AI Agent Skills 市场平台，基于 Next.js 14 App Router 全栈方案构建。平台融合终端/代码风格的 UI 美学与现代 Web 交互体验，为开发者提供 Skill 的发现、安装、发布和管理能力。

### 设计目标

- 采用终端/代码风格 UI，致敬开发者文化，同时保持现代 Web 的易用性
- 全栈 Next.js 方案，Server Components + Server Actions 实现高性能 SSR
- 语义搜索 + AI 推荐，提供智能化的 Skill 发现体验
- CLI 一键安装，无缝衔接开发者工作流

### 参考风格分析

| 参考站点 | 核心风格 | 借鉴要素 |
|---------|---------|---------|
| skillhub.club | CLI 风格首页，突出搜索和安装命令 | 首页 Hero 区域的终端模拟器、安装命令展示 |
| skillhub.tencent.com | 中文优化，精选榜单 + 分类浏览，卡片式布局 | 卡片式 Skill 展示、分类导航、榜单设计 |
| skillsmp.com | 终端/代码风格 UI，目录结构分类，代码注释风格 FAQ | 代码目录式分类导航、代码注释风格的信息展示 |

**综合设计方向**：以终端/代码美学为视觉基调，结合卡片式布局的信息密度优势，打造面向中文开发者的 Skills 市场。

---

## 架构

### 技术选型

| 层级 | 技术方案 | 说明 |
| ----- | ----- | ----- |
| 框架 | Next.js 14 (App Router) | RSC + Server Actions，全栈一体 |
| UI | Tailwind CSS + shadcn/ui | 原子化样式 + 可定制组件库 |
| 数据库 | PostgreSQL + pgvector + Prisma ORM | 本地 Docker / 华为云 RDS |
| 搜索 | pgvector + OpenAI Embeddings | 向量语义搜索 |
| 认证 | NextAuth.js v5 | 邮箱 + GitHub OAuth |
| 缓存 | Redis | 本地 Docker / 华为云 DCS |
| 存储 | 华为云 OBS（对象存储服务） | Skill 包文件存储，S3 兼容 API |
| 支付 | Stripe | Pro 会员订阅支付 |
| 邮件 | Resend | 订阅通知、邀请邮件 |
| 服务器 | 华为云 ECS（弹性云服务器） | Docker Compose 部署 |
| CDN | 华为云 CDN | 静态资源加速（可选，后期开启） |
| 域名/DNS | 华为云 DNS | 域名解析管理 |
| 容器化 | Docker + Docker Compose | 本地开发与生产环境一致 |

### 部署策略：分阶段低成本方案

#### 环境架构

采用 Docker Compose 统一管理所有服务，本地开发和生产环境使用同一套编排配置，通过环境变量切换。

```yaml
# docker-compose.yml（本地开发 + 生产共用）
services:
  app:
    build: .
    ports:
      - "3000:3000"
    env_file: .env
    depends_on:
      - postgres
      - redis

  postgres:
    image: pgvector/pgvector:pg16
    volumes:
      - pgdata:/var/lib/postgresql/data
    environment:
      POSTGRES_DB: skillshub
      POSTGRES_USER: ${DB_USER}
      POSTGRES_PASSWORD: ${DB_PASSWORD}
    ports:
      - "5432:5432"

  redis:
    image: redis:7-alpine
    volumes:
      - redisdata:/data
    ports:
      - "6379:6379"

  nginx:
    image: nginx:alpine
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./nginx/conf.d:/etc/nginx/conf.d
      - ./nginx/certs:/etc/nginx/certs
    depends_on:
      - app

volumes:
  pgdata:
  redisdata:
```

#### 阶段一：本地开发（零成本）

- 所有服务跑在本地 Docker Compose
- PostgreSQL + pgvector、Redis 都在容器内
- OBS 用本地 MinIO 容器模拟（S3 兼容 API）
- `docker compose up` 一键启动全部环境

#### 阶段二：上线初期（低成本，约 ¥200-400/月）

| 资源 | 规格 | 预估月费 |
| ----- | ----- | ----- |
| 华为云 ECS | 1vCPU / 2GB（突发型） | ¥50-100 |
| PostgreSQL + Redis | 跑在 ECS 的 Docker 容器内 | ¥0（包含在 ECS） |
| 华为云 OBS | 按量付费（初期存储量小） | ¥5-10 |
| 域名 + DNS | .com 域名 | ¥60/年 |
| SSL | Let's Encrypt 免费证书 | ¥0 |

核心思路：初期数据库和 Redis 不单独购买云服务，全部跑在 ECS 的 Docker 容器里，用 Docker Volume 持久化数据。

#### 阶段三：用户增长后升级（按需扩展）

当单机 Docker 扛不住时，逐步拆分：

| 升级项 | 触发条件 | 操作 |
| ----- | ----- | ----- |
| ECS 升配 | CPU/内存不足 | 升级到 2vCPU/4GB |
| 数据库外迁 | 数据量 > 10GB 或并发高 | 迁移到华为云 RDS PostgreSQL |
| Redis 外迁 | 缓存命中率下降 | 迁移到华为云 DCS Redis |
| 开启 CDN | 静态资源请求量大 | 华为云 CDN 加速 |
| 多实例部署 | 单机无法承载 | Docker Swarm 或 K8s |

升级时只需修改 `.env` 中的连接字符串，应用代码无需改动。

#### Dockerfile

```dockerfile
FROM node:20-alpine AS base

FROM base AS deps
WORKDIR /app
COPY package.json pnpm-lock.yaml ./
RUN corepack enable pnpm && pnpm install --frozen-lockfile

FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN corepack enable pnpm && pnpm build

FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public
EXPOSE 3000
CMD ["node", "server.js"]
```

### 高层架构图

```mermaid
graph TB
    subgraph Client["客户端"]
        Browser["浏览器"]
        CLI["CLI Tool (Node.js)"]
    end

    subgraph HuaweiCloud["华为云 ECS"]
        Nginx["Nginx 反向代理 + SSL"]
        subgraph Docker["Docker Compose"]
            NextApp["Next.js App (:3000)"]
            PG["PostgreSQL + pgvector (:5432)"]
            RedisC["Redis (:6379)"]
        end
    end

    OBS["华为云 OBS"]
    CDN["华为云 CDN（可选）"]

    Browser --> CDN
    CDN --> Nginx
    Browser --> Nginx
    CLI --> Nginx
    Nginx --> NextApp
    NextApp --> PG
    NextApp --> RedisC
    NextApp --> OBS
```

### 目录结构

```
skillshub/
├── app/                          # Next.js App Router
│   ├── layout.tsx                # 根布局（全局导航、终端风格主题）
│   ├── page.tsx                  # 首页
│   ├── search/page.tsx           # 搜索结果页
│   ├── categories/               # 分类浏览
│   │   ├── page.tsx              # 分类列表
│   │   └── [slug]/page.tsx       # 分类详情
│   ├── rankings/page.tsx         # 榜单页
│   ├── skills/
│   │   └── [id]/page.tsx         # Skill 详情页
│   ├── stacks/                   # Skill Stacks
│   │   ├── page.tsx
│   │   └── [id]/page.tsx
│   ├── dashboard/                # 个人中心（需登录）
│   │   ├── page.tsx
│   │   ├── favorites/page.tsx
│   │   └── subscriptions/page.tsx
│   ├── publish/                  # 发布管理（需 Developer 角色）
│   │   ├── page.tsx
│   │   ├── new/page.tsx
│   │   ├── [id]/edit/page.tsx
│   │   └── editor/page.tsx       # SKILL.md 在线编辑器
│   ├── pro/page.tsx              # Pro 会员页
│   ├── enterprise/page.tsx       # 企业版页
│   ├── auth/                     # 认证页面
│   │   ├── login/page.tsx
│   │   └── register/page.tsx
│   └── api/                      # API Routes
│       ├── skills/               # Skill CRUD
│       ├── search/               # 搜索 API
│       ├── cli/                  # CLI 工具 API
│       ├── ai/recommend/         # AI 推荐
│       ├── subscriptions/        # 订阅管理
│       └── webhooks/             # Stripe webhooks
├── components/                   # 共享组件
│   ├── ui/                       # 基础 UI 组件 (shadcn/ui)
│   ├── terminal/                 # 终端风格组件
│   ├── skill-card.tsx            # Skill 卡片
│   ├── search-bar.tsx            # 搜索栏
│   ├── category-tree.tsx         # 分类树
│   ├── ranking-list.tsx          # 榜单列表
│   └── skill-md-editor.tsx       # SKILL.md 编辑器
├── lib/                          # 工具库
│   ├── db.ts                     # Prisma 客户端
│   ├── auth.ts                   # NextAuth 配置
│   ├── search.ts                 # 搜索逻辑
│   ├── ai.ts                     # AI 推荐逻辑
│   ├── security.ts               # 安全扫描
│   └── validators.ts             # SKILL.md 验证器
├── prisma/
│   └── schema.prisma             # 数据库 Schema
└── cli/                          # CLI 工具（独立 npm 包）
    ├── index.ts
    └── commands/
```

---

## 组件与接口

### UI 设计方案

#### 设计语言：Terminal-Modern Fusion

整体视觉风格融合终端/代码美学与现代 Web 设计，核心设计原则：

- **色彩体系**：深色主题为主（`#0a0a0a` 背景），绿色（`#22c55e`）作为主色调模拟终端光标/文字，辅以蓝色（`#3b82f6`）和紫色（`#a855f7`）区分不同信息层级
- **字体**：代码区域使用等宽字体（JetBrains Mono / Fira Code），正文使用 Inter + 思源黑体
- **动效**：打字机效果、光标闪烁、终端滚动动画，营造"正在执行命令"的沉浸感
- **圆角策略**：小圆角（4px）模拟终端窗口，避免过度圆润

#### 页面设计详解

##### 1. 首页 (Hero + 发现)

```
┌─────────────────────────────────────────────────────────┐
│  🟢 SkillsHub    搜索...    分类  榜单  Stacks  登录    │  ← 全局导航栏（毛玻璃深色背景）
├─────────────────────────────────────────────────────────┤
│                                                         │
│  ┌─────────────────────────────────────────────────┐    │
│  │ $ skillshub search "帮我做PPT"                   │    │  ← 终端模拟器 Hero
│  │ > 正在搜索匹配的 Skills...                       │    │     打字机动效
│  │ ✓ 找到 12 个匹配 Skills                          │    │
│  │                                                   │    │
│  │ $ skillshub install @ppt-master                  │    │
│  │ > 安装成功 ✓                                     │    │
│  │ █                                                 │    │  ← 闪烁光标
│  └─────────────────────────────────────────────────┘    │
│                                                         │
│  ┌─ 搜索框（大尺寸，终端风格输入框）──────────────┐    │
│  │ $ search > 输入你想做的事情...                    │    │
│  └──────────────────────────────────────────────────┘    │
│                                                         │
│  // ─── 热门分类 ─────────────────────────────────      │  ← 代码注释风格标题
│  ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐          │
│  │ 📝   │ │ 💻   │ │ 🎨   │ │ 📊   │ │ 🔧   │          │  ← 分类卡片（悬浮发光效果）
│  │ 写作  │ │ 编程  │ │ 设计  │ │ 数据  │ │ 工具  │          │
│  │ 128  │ │ 256  │ │ 64   │ │ 96   │ │ 192  │          │
│  └──────┘ └──────┘ └──────┘ └──────┘ └──────┘          │
│                                                         │
│  // ─── 精选 Skills ──────────────────────────────      │
│  ┌─────────────────┐ ┌─────────────────┐                │
│  │ skill-card      │ │ skill-card      │                │  ← Skill 卡片网格
│  │ ┌─ @author ──┐  │ │ ┌─ @author ──┐  │                │     终端窗口风格边框
│  │ │ Skill Name │  │ │ │ Skill Name │  │                │
│  │ │ 描述摘要...│  │ │ │ 描述摘要...│  │                │
│  │ │ ⬇ 1.2k ⭐4.8│ │ │ ⬇ 980 ⭐4.6 │  │                │
│  │ └────────────┘  │ │ └────────────┘  │                │
│  └─────────────────┘ └─────────────────┘                │
│                                                         │
│  // ─── 推荐 Stacks ─────────────────────────────      │
│  ┌─────────────────────────────────────────────────┐    │
│  │ 📦 "帮我做PPT" Stack  ─  包含 5 个 Skills       │    │  ← Stack 横向滚动卡片
│  │ $ skillshub install --stack ppt-master           │    │
│  └─────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────┘
```

##### 2. Skill 卡片组件 (SkillCard)

```
┌─────────────────────────────────┐
│ 🟢 skill-name          v1.2.0  │  ← 终端窗口标题栏风格
├─────────────────────────────────┤
│ @author-name                    │
│                                 │
│ 一句话描述这个 Skill 的功能     │
│ 和使用场景...                   │
│                                 │
│ ┌───────┐ ┌───────┐ ┌───────┐  │
│ │Claude │ │ Codex │ │Gemini │  │  ← 支持的 Agent 标签
│ └───────┘ └───────┘ └───────┘  │
│                                 │
│ ⬇ 1,234   ⭐ 4.8 (56)   🛡️ ✓  │  ← 下载量、评分、安全状态
│                                 │
│ $ skillshub install skill-name  │  ← 安装命令（点击复制）
└─────────────────────────────────┘
```

##### 3. 分类浏览页（代码目录风格）

```
┌─────────────────────────────────────────────────────────┐
│  // ─── 分类浏览 ─────────────────────────────────      │
│                                                         │
│  📂 categories/                                         │
│  ├── 📁 writing/          (128 skills)                  │  ← 代码目录树风格
│  │   ├── 📁 copywriting/  (32 skills)                   │     展开/折叠交互
│  │   ├── 📁 translation/  (48 skills)                   │
│  │   └── 📁 blogging/     (48 skills)                   │
│  ├── 📁 coding/           (256 skills)                  │
│  │   ├── 📁 frontend/     (96 skills)                   │
│  │   ├── 📁 backend/      (80 skills)                   │
│  │   └── 📁 devops/       (80 skills)                   │
│  ├── 📁 design/           (64 skills)                   │
│  └── 📁 data/             (96 skills)                   │
│                                                         │
│  ─────────────────────────────────────────────────      │
│  排序: [下载量 ▼] [评分] [最新]                         │
│                                                         │
│  ┌─ skill-card ─┐ ┌─ skill-card ─┐ ┌─ skill-card ─┐   │
│  │  ...         │ │  ...         │ │  ...         │   │
│  └──────────────┘ └──────────────┘ └──────────────┘   │
└─────────────────────────────────────────────────────────┘
```

##### 4. Skill 详情页

```
┌─────────────────────────────────────────────────────────┐
│  ┌─────────────────────────────────────────────────┐    │
│  │ 🟢 skill-name                                    │    │  ← 终端窗口风格头部
│  │ v2.1.0 · @author · 更新于 2024-01-15            │    │
│  │                                                   │    │
│  │ ⬇ 12,345  ⭐ 4.8 (234)  🛡️ 安全扫描通过         │    │
│  │                                                   │    │
│  │ ┌──────────┐ ┌──────────┐ ┌──────────┐           │    │
│  │ │ 📋 复制   │ │ ⭐ 收藏   │ │ 🔔 订阅   │           │    │
│  │ └──────────┘ └──────────┘ └──────────┘           │    │
│  └─────────────────────────────────────────────────┘    │
│                                                         │
│  // ─── 安装 ─────────────────────────────────────      │
│  ┌─────────────────────────────────────────────────┐    │
│  │ # Claude                                         │    │  ← Tab 切换不同 Agent
│  │ $ skillshub install skill-name --agent claude    │    │     的安装命令
│  │                                          [复制]  │    │
│  └─────────────────────────────────────────────────┘    │
│                                                         │
│  // ─── 描述 ─────────────────────────────────────      │
│  Markdown 渲染的详细描述...                              │
│                                                         │
│  // ─── 使用示例 ──────────────────────────────────     │
│  ```                                                    │
│  代码示例...                                            │
│  ```                                                    │
│                                                         │
│  // ─── 依赖说明 ──────────────────────────────────     │
│  运行环境: Node.js >= 18                                │
│  API Keys: OpenAI API Key (必需)                        │
│                                                         │
│  // ─── 安全报告 ──────────────────────────────────     │
│  🛡️ 风险等级: 低                                        │
│  ✓ 无恶意代码  ✓ 无敏感权限  ✓ 依赖安全                │
│                                                         │
│  // ─── 版本历史 ──────────────────────────────────     │
│  v2.1.0 (2024-01-15) - 新增 Gemini 支持                │
│  v2.0.0 (2024-01-01) - 重构核心逻辑                    │
│  v1.0.0 (2023-12-01) - 初始发布                        │
└─────────────────────────────────────────────────────────┘
```

##### 5. SKILL.md 在线编辑器

```
┌─────────────────────────────────────────────────────────┐
│  ┌──────────────────────┬──────────────────────────┐    │
│  │ 编辑器 (Monaco)       │ 实时预览                  │    │  ← 左右分栏
│  │                       │                           │    │
│  │ ---                   │ ┌─ 渲染效果 ──────────┐  │    │
│  │ name: my-skill        │ │                      │  │    │
│  │ version: 1.0.0        │ │  my-skill v1.0.0     │  │    │
│  │ description: ...      │ │  这是一个示例 Skill   │  │    │
│  │ ---                   │ │  ...                  │  │    │
│  │                       │ │                      │  │    │
│  │ # 使用说明            │ │  # 使用说明           │  │    │
│  │ ...                   │ │  ...                  │  │    │
│  │                       │ └──────────────────────┘  │    │
│  │ ⚠ 第3行: version 格式 │                           │    │  ← 实时验证提示
│  └──────────────────────┴──────────────────────────┘    │
│                                                         │
│  [选择模板 ▼]  [验证]  [保存]  [发布]                   │
└─────────────────────────────────────────────────────────┘
```

##### 6. 榜单页

```
┌─────────────────────────────────────────────────────────┐
│  // ─── 排行榜 ───────────────────────────────────      │
│                                                         │
│  [🔥 下载量] [⭐ 评分] [🆕 最新发布]                     │  ← Tab 切换榜单维度
│                                                         │
│  ┌─────────────────────────────────────────────────┐    │
│  │ #1  skill-name-1     @author   ⬇ 50,234  ⭐4.9 │    │
│  │ #2  skill-name-2     @author   ⬇ 48,123  ⭐4.8 │    │  ← 列表式排名
│  │ #3  skill-name-3     @author   ⬇ 45,678  ⭐4.7 │    │     前三名高亮
│  │ ─────────────────────────────────────────────── │    │
│  │ #4  skill-name-4     @author   ⬇ 42,345  ⭐4.6 │    │
│  │ #5  skill-name-5     @author   ⬇ 40,123  ⭐4.5 │    │
│  │ ...                                             │    │
│  └─────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────┘
```

##### 7. 全局导航栏

```
┌─────────────────────────────────────────────────────────┐
│ 🟢 SkillsHub   [$ search >___________]   分类  榜单    │
│                  Stacks  Pro   [登录] [GitHub ⭐]       │
└─────────────────────────────────────────────────────────┘
```

- 深色毛玻璃背景（`backdrop-blur`），固定顶部
- 搜索框始终可见，终端风格 `$` 前缀
- 移动端折叠为汉堡菜单

##### 8. 响应式策略

| 断点 | 布局策略 |
|------|---------|
| Desktop (≥1024px) | 3-4 列卡片网格，侧边分类树 |
| Tablet (768-1023px) | 2 列卡片网格，顶部分类导航 |
| Mobile (<768px) | 单列卡片，底部 Tab 导航，汉堡菜单 |

### 核心组件接口

```typescript
// Skill 卡片组件
interface SkillCardProps {
  skill: {
    id: string;
    name: string;
    version: string;
    author: string;
    description: string;
    downloads: number;
    rating: number;
    ratingCount: number;
    securityStatus: 'passed' | 'failed' | 'pending';
    supportedAgents: AgentType[];
    installCommand: string;
  };
  variant?: 'grid' | 'list';
}

// 搜索栏组件
interface SearchBarProps {
  placeholder?: string;
  onSearch: (query: string) => void;
  suggestions?: SearchSuggestion[];
  showTerminalPrefix?: boolean;  // 显示 $ 前缀
}

// 分类树组件
interface CategoryTreeProps {
  categories: Category[];
  selectedSlug?: string;
  onSelect: (slug: string) => void;
  style?: 'directory' | 'tabs';  // 目录树 or Tab 风格
}

// 榜单列表组件
interface RankingListProps {
  items: RankedSkill[];
  dimension: 'downloads' | 'rating' | 'newest';
  highlightTop?: number;  // 高亮前 N 名
}

// SKILL.md 编辑器组件
interface SkillMdEditorProps {
  initialContent?: string;
  templates: SkillMdTemplate[];
  onSave: (content: string) => void;
  onValidate: (content: string) => ValidationResult;
}

// 终端模拟器组件（首页 Hero）
interface TerminalHeroProps {
  commands: TerminalCommand[];
  typingSpeed?: number;
  cursorBlink?: boolean;
}
```

### API 接口设计

```typescript
// 搜索 API
// GET /api/search?q={query}&page={page}&limit={limit}
interface SearchResponse {
  results: SkillSummary[];
  total: number;
  suggestions?: string[];
}

// Skill CRUD
// GET /api/skills/:id
// POST /api/skills (需要 Developer 角色)
// PUT /api/skills/:id (需要所有者权限)
// DELETE /api/skills/:id

// AI 推荐
// POST /api/ai/recommend
interface RecommendRequest {
  description: string;  // 自然语言需求描述
}
interface RecommendResponse {
  skills: RecommendedSkill[];
  relationships: SkillRelationship[];
}

// CLI API
// GET /api/cli/install/:skillName/:version?
// GET /api/cli/list (需要认证)
// POST /api/cli/auth (CLI 登录)

// 订阅 API
// POST /api/subscriptions
// DELETE /api/subscriptions/:id
// GET /api/subscriptions (需要认证)

// 榜单 API
// GET /api/rankings?dimension={dimension}&limit={limit}
```

---

## 数据模型

### Prisma Schema

```prisma
// 用户
model User {
  id            String    @id @default(cuid())
  email         String    @unique
  name          String?
  image         String?
  role          UserRole  @default(USER)
  emailVerified DateTime?
  accounts      Account[]           // OAuth 账号关联
  skills        Skill[]             // 发布的 Skills
  ratings       Rating[]            // 评分记录
  favorites     Favorite[]          // 收藏
  subscriptions Subscription[]      // 订阅
  proMembership ProMembership?      // Pro 会员
  teamMembers   TeamMember[]        // 企业团队成员
  createdAt     DateTime  @default(now())
  updatedAt     DateTime  @updatedAt
}

enum UserRole {
  USER
  DEVELOPER
  ADMIN
}

// Skill
model Skill {
  id              String    @id @default(cuid())
  name            String    @unique
  slug            String    @unique
  description     String
  content         String    // SKILL.md 完整内容
  authorId        String
  author          User      @relation(fields: [authorId], references: [id])
  categoryId      String
  category        Category  @relation(fields: [categoryId], references: [id])
  downloads       Int       @default(0)
  ratingAvg       Float     @default(0)
  ratingCount     Int       @default(0)
  supportedAgents AgentType[]
  dependencies    Json?     // 依赖说明 JSON
  isPublished     Boolean   @default(false)
  versions        SkillVersion[]
  ratings         Rating[]
  favorites       Favorite[]
  subscriptions   Subscription[]
  stackItems      StackItem[]
  securityReports SecurityReport[]
  embedding       Unsupported("vector(1536)")?  // pgvector 语义向量
  createdAt       DateTime  @default(now())
  updatedAt       DateTime  @updatedAt

  @@index([categoryId])
  @@index([downloads])
  @@index([ratingAvg])
}

enum AgentType {
  CLAUDE
  CODEX
  GEMINI
  COPILOT
  CUSTOM
}

// Skill 版本
model SkillVersion {
  id              String   @id @default(cuid())
  skillId         String
  skill           Skill    @relation(fields: [skillId], references: [id], onDelete: Cascade)
  version         String   // semver 格式
  content         String   // 该版本的 SKILL.md 内容
  changelog       String?
  packageUrl      String?  // 华为云 OBS 包文件 URL
  isActive        Boolean  @default(true)
  securityReport  SecurityReport?
  createdAt       DateTime @default(now())

  @@unique([skillId, version])
}

// 分类
model Category {
  id        String     @id @default(cuid())
  name      String
  slug      String     @unique
  icon      String?
  parentId  String?
  parent    Category?  @relation("CategoryTree", fields: [parentId], references: [id])
  children  Category[] @relation("CategoryTree")
  skills    Skill[]
  createdAt DateTime   @default(now())

  @@index([parentId])
}

// 评分
model Rating {
  id        String   @id @default(cuid())
  userId    String
  user      User     @relation(fields: [userId], references: [id])
  skillId   String
  skill     Skill    @relation(fields: [skillId], references: [id], onDelete: Cascade)
  score     Int      // 1-5
  comment   String?
  createdAt DateTime @default(now())

  @@unique([userId, skillId])
}

// 收藏
model Favorite {
  id        String   @id @default(cuid())
  userId    String
  user      User     @relation(fields: [userId], references: [id])
  skillId   String
  skill     Skill    @relation(fields: [skillId], references: [id], onDelete: Cascade)
  createdAt DateTime @default(now())

  @@unique([userId, skillId])
}

// 订阅
model Subscription {
  id        String           @id @default(cuid())
  userId    String
  user      User             @relation(fields: [userId], references: [id])
  type      SubscriptionType
  targetId  String           // Skill ID 或 Category ID
  skill     Skill?           @relation(fields: [targetId], references: [id])
  createdAt DateTime         @default(now())

  @@unique([userId, type, targetId])
}

enum SubscriptionType {
  SKILL
  CATEGORY
}

// 安全扫描报告
model SecurityReport {
  id            String      @id @default(cuid())
  skillId       String
  skill         Skill       @relation(fields: [skillId], references: [id], onDelete: Cascade)
  versionId     String?     @unique
  version       SkillVersion? @relation(fields: [versionId], references: [id])
  riskLevel     RiskLevel
  passed        Boolean
  findings      Json        // 具体风险项列表
  createdAt     DateTime    @default(now())
}

enum RiskLevel {
  LOW
  MEDIUM
  HIGH
}

// Skill Stack
model SkillStack {
  id          String      @id @default(cuid())
  name        String
  slug        String      @unique
  description String
  authorId    String
  items       StackItem[]
  createdAt   DateTime    @default(now())
  updatedAt   DateTime    @updatedAt
}

model StackItem {
  id        String     @id @default(cuid())
  stackId   String
  stack     SkillStack @relation(fields: [stackId], references: [id], onDelete: Cascade)
  skillId   String
  skill     Skill      @relation(fields: [skillId], references: [id])
  note      String?    // 协作说明
  order     Int

  @@unique([stackId, skillId])
}

// Pro 会员
model ProMembership {
  id               String   @id @default(cuid())
  userId           String   @unique
  user             User     @relation(fields: [userId], references: [id])
  stripeCustomerId String?
  stripeSubId      String?
  status           MembershipStatus
  expiresAt        DateTime
  createdAt        DateTime @default(now())
}

enum MembershipStatus {
  ACTIVE
  CANCELLED
  EXPIRED
}

// 企业团队
model Team {
  id        String       @id @default(cuid())
  name      String
  members   TeamMember[]
  createdAt DateTime     @default(now())
}

model TeamMember {
  id        String     @id @default(cuid())
  teamId    String
  team      Team       @relation(fields: [teamId], references: [id], onDelete: Cascade)
  userId    String
  user      User       @relation(fields: [userId], references: [id])
  role      TeamRole
  createdAt DateTime   @default(now())

  @@unique([teamId, userId])
}

enum TeamRole {
  ADMIN
  DEVELOPER
  MEMBER
}
```

### 关键数据流

```mermaid
sequenceDiagram
    participant U as User
    participant FE as Next.js Frontend
    participant SA as Server Action
    participant DB as PostgreSQL (Docker)
    participant AI as OpenAI API
    participant OBS as 华为云 OBS

    Note over U,OBS: 语义搜索流程
    U->>FE: 输入搜索查询
    FE->>SA: searchSkills(query)
    SA->>AI: 生成查询向量 embedding
    AI-->>SA: vector(1536)
    SA->>DB: pgvector 相似度查询
    DB-->>SA: 匹配结果
    SA-->>FE: 排序后的 Skill 列表
    FE-->>U: 展示搜索结果

    Note over U,OBS: Skill 发布流程
    U->>FE: 提交 SKILL.md
    FE->>SA: publishSkill(content)
    SA->>SA: 验证 SKILL.md 格式
    SA->>AI: 生成 Skill embedding
    SA->>OBS: 上传 Skill 包
    SA->>DB: 创建 Skill + Version 记录
    SA->>SA: 触发安全扫描
    SA-->>FE: 发布成功
```

---

## 正确性属性

*属性是在系统所有有效执行中都应成立的特征或行为——本质上是关于系统应该做什么的形式化陈述。属性是人类可读规范与机器可验证正确性保证之间的桥梁。*

### Property 1: 搜索结果按相关度排序

*For any* 搜索查询和 Skill 数据集，搜索引擎返回的结果列表中，每个结果的相关度分数应大于等于其后一个结果的相关度分数。

**Validates: Requirements 1.1**

### Property 2: 搜索结果数据完整性

*For any* 搜索结果中的 Skill 条目，该条目必须包含 Skill 名称、描述摘要、下载量和评分四个非空字段。

**Validates: Requirements 1.2**

### Property 3: 搜索建议响应

*For any* 非空搜索前缀输入，搜索建议 API 应返回一个非空的建议列表，且每个建议项包含该前缀子串。

**Validates: Requirements 1.4**

### Property 4: 分类 Skill 归属正确性

*For any* 分类和该分类下返回的 Skill 列表，列表中每个 Skill 的 categoryId 应等于该分类的 ID（或其子分类的 ID）。

**Validates: Requirements 2.1, 2.2**

### Property 5: 列表排序正确性

*For any* Skill 列表和排序维度（下载量、评分、最新更新），返回的列表应按该维度严格非递增排序。

**Validates: Requirements 2.3, 3.1**

### Property 6: 分类树层级一致性

*For any* 分类树中的子分类，其 parentId 应指向一个存在的父分类，且不存在循环引用。

**Validates: Requirements 2.4**

### Property 7: 榜单数据完整性

*For any* 榜单条目，应包含排名、名称、描述摘要和对应指标数值，且榜单长度不超过 50。

**Validates: Requirements 3.2**

### Property 8: AI 推荐结果结构完整性

*For any* 自然语言需求描述的推荐结果，每个推荐的 Skill 应包含推荐理由字段，且结果集应包含 Skill 之间的协作关系说明。

**Validates: Requirements 4.1, 4.2**

### Property 9: Skill 详情数据完整性

*For any* 已发布的 Skill，其详情数据应包含：名称、版本号、作者、描述、使用示例、安装命令、下载量、平均评分、评分人数、最近更新日期、安全扫描结果、依赖说明和支持的 Agent 类型列表。

**Validates: Requirements 5.1, 5.2, 5.3, 5.4, 5.6, 12.3**

### Property 10: 安装命令生成正确性

*For any* Skill 和其支持的 Agent 类型，生成的安装命令应包含正确的 Skill 名称和 Agent 标识符。

**Validates: Requirements 5.5**

### Property 11: SKILL_MD 验证 round-trip

*For any* 合法的 SKILL_MD 内容，验证器应返回通过；*For any* 不合法的 SKILL_MD 内容，验证器应返回非空的错误信息列表及修正建议。

**Validates: Requirements 6.1, 6.5, 7.3**

### Property 12: 版本历史保留

*For any* Skill，每次提交新版本后，版本列表长度应增加 1，且所有历史版本仍然可查询。

**Validates: Requirements 6.2**

### Property 13: 版本回滚正确性

*For any* Skill 和其任意历史版本，执行回滚操作后，当前活跃版本的内容应与目标历史版本的内容一致。

**Validates: Requirements 6.3**

### Property 14: 发布触发安全扫描

*For any* 新发布的 Skill 或新版本，系统应自动创建对应的安全扫描报告记录，且报告包含风险等级和风险项列表。

**Validates: Requirements 6.4, 12.1, 12.2**

### Property 15: 高风险阻止发布

*For any* 安全扫描结果为高风险的 Skill 版本，系统应阻止该版本发布（isPublished 保持 false）。

**Validates: Requirements 12.4**

### Property 16: CLI install/uninstall round-trip

*For any* 已发布的 Skill，执行安装后再执行卸载，本地 Skill 列表应不再包含该 Skill。

**Validates: Requirements 8.1, 8.3**

### Property 17: CLI 更新版本正确性

*For any* 本地已安装的 Skill（非最新版本），执行更新命令后，本地版本号应等于远程最新版本号。

**Validates: Requirements 8.2**

### Property 18: CLI 列表一致性

*For any* 本地已安装的 Skill 集合，执行列表命令返回的结果应与实际安装的 Skill 集合一致（名称和版本号完全匹配）。

**Validates: Requirements 8.4**

### Property 19: Skill Stack 数据完整性

*For any* Skill Stack，其列表展示应包含名称、描述和包含的 Skill 数量；其详情应包含所有关联的 Skill 及协作说明。

**Validates: Requirements 9.1, 9.2**

### Property 20: Stack 批量安装完整性

*For any* Skill Stack，执行批量安装后，本地应包含该 Stack 中的所有 Skill。

**Validates: Requirements 9.3**

### Property 21: 订阅 subscribe/unsubscribe round-trip

*For any* User 和订阅目标（Skill 或分类），订阅后该目标应出现在订阅列表中；退订后该目标应从订阅列表中移除。

**Validates: Requirements 10.1, 10.4**

### Property 22: 订阅通知触发

*For any* 已订阅某 Skill 的 User，当该 Skill 发布新版本时，系统应生成一条通知事件指向该 User。

**Validates: Requirements 10.2**

### Property 23: 注册登录 round-trip

*For any* 有效的邮箱和密码组合，注册后使用相同凭据登录应成功，且返回的用户信息与注册信息一致。

**Validates: Requirements 11.1**

### Property 24: 个人中心数据一致性

*For any* 已登录 User，个人中心返回的收藏列表、发布的 Skill 列表应与数据库中该 User 的实际关联数据一致。

**Validates: Requirements 11.3**

### Property 25: 收藏 add/remove round-trip

*For any* User 和 Skill，收藏后该 Skill 应出现在收藏列表中；取消收藏后应从列表中移除。

**Validates: Requirements 11.4**

### Property 26: 评分平均值数学正确性

*For any* Skill 和一组评分值，该 Skill 的平均评分应等于所有评分值的算术平均值（精度误差 ≤ 0.01）。

**Validates: Requirements 11.5**

### Property 27: Pro 会员权限控制

*For any* User，当且仅当其拥有有效的 Pro Membership 时，才能访问 AI 自动评测报告接口。

**Validates: Requirements 13.4**

### Property 28: 企业私有 Skill 库访问控制

*For any* 企业私有 Skill 和任意 User，该 User 能访问该 Skill 当且仅当其是该企业团队的成员。

**Validates: Requirements 14.1**

### Property 29: 团队角色权限正确性

*For any* 团队成员，其角色应在 ADMIN/DEVELOPER/MEMBER 枚举内，且不同角色的操作权限应符合预定义的权限矩阵。

**Validates: Requirements 14.2**

---

## 错误处理

### 错误处理策略

| 场景 | 处理方式 | 用户反馈 |
|------|---------|---------|
| 搜索无结果 | 返回空列表 + 推荐分类 | "未找到匹配结果，试试浏览这些分类" |
| SKILL_MD 验证失败 | 返回错误列表 + 行号 + 修正建议 | 编辑器内联错误提示 |
| 安全扫描高风险 | 阻止发布 + 通知开发者 | "检测到高风险项，请修复后重新提交" |
| CLI 网络错误 | 捕获异常 + 展示错误信息 + 重试选项 | `Error: 网络连接失败，使用 --retry 重试` |
| 未授权访问 | 返回 401 + 重定向登录 | "请先登录" |
| 权限不足 | 返回 403 + 说明所需权限 | "需要 Developer 角色才能发布 Skill" |
| 支付失败 | Stripe webhook 处理 + 状态回滚 | "支付未完成，请重试" |
| 数据库操作失败 | 事务回滚 + 日志记录 | "操作失败，请稍后重试" |
| 文件上传超限 | 前端 + 后端双重校验 | "文件大小超过限制（最大 10MB）" |
| API 限流 | Redis 计数器 + 429 响应 | "请求过于频繁，请稍后再试" |

### 全局错误边界

```typescript
// app/error.tsx - Next.js 错误边界
// 捕获未处理的运行时错误，展示友好的错误页面
// 提供"重试"和"返回首页"操作

// app/not-found.tsx - 404 页面
// 终端风格的 404 页面：
// $ skillshub find page
// > Error: Page not found (404)
// > 试试搜索你想找的内容...
```

---

## 测试策略

### 双重测试方法

本项目采用单元测试 + 属性测试的双重测试策略：

- **单元测试**：验证具体示例、边界情况和错误条件
- **属性测试**：验证跨所有输入的通用属性

### 属性测试配置

- **库选择**：fast-check（TypeScript 生态最成熟的属性测试库）
- **最小迭代次数**：每个属性测试至少 100 次迭代
- **标签格式**：每个测试必须包含注释引用设计文档中的属性
  - 格式：`Feature: skillshub, Property {number}: {property_text}`
- **每个正确性属性必须由单个属性测试实现**

### 单元测试范围

单元测试聚焦于：
- 具体示例（如特定 SKILL_MD 模板的验证）
- 集成点（如 API 路由的请求/响应格式）
- 边界情况（如空搜索、网络错误、文件超限）
- 错误条件（如未授权访问、格式验证失败）

### 属性测试范围

属性测试覆盖设计文档中定义的 29 个正确性属性，重点包括：
- 搜索排序正确性（Property 1, 5）
- 数据完整性（Property 2, 7, 8, 9, 19）
- Round-trip 属性（Property 11, 13, 16, 21, 23, 25）
- 权限控制（Property 15, 27, 28, 29）
- 数学正确性（Property 26）

### 测试工具链

| 工具 | 用途 |
|------|------|
| Vitest | 单元测试运行器 |
| fast-check | 属性测试库 |
| Testing Library | React 组件测试 |
| MSW | API Mock |
| Prisma (SQLite) | 测试数据库 |
