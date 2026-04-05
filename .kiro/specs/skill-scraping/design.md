# 设计文档：Skill 爬取系统

## 概述

为 SkillsHub 平台构建一套多站点 Skill 元数据爬取系统。系统采用适配器模式，针对 4 个目标站点（skillsmp.com、clawhub.ai、skillhub.tencent.com、skillhub.club）分别实现爬取逻辑，通过 Redis 队列调度任务，经数据标准化、分类映射、去重后写入独立的 ScrapedSkill 表（与现有 Skill 表完全解耦）。管理员通过 dashboard 内的爬取管理页面触发和监控爬取任务。

核心技术选型：
- Playwright（无头浏览器）：处理 JS 渲染和滚动加载场景
- Redis（ioredis）：任务队列、进度追踪、速率限制
- Prisma：数据存储和查询
- Next.js API Routes：管理界面后端接口
- Server Actions：管理界面交互操作

## 架构

```mermaid
graph TB
    subgraph 管理界面
        A[Admin Dashboard] -->|触发爬取| B[API Routes]
        A -->|查询状态| B
    end

    subgraph 爬取引擎
        B -->|提交任务| C[Scrape Queue<br/>Redis]
        C -->|调度| D[Scrape Engine]
        D -->|选择适配器| E{Adapter Router}
        E --> F[SkillsMP Adapter<br/>Playwright]
        E --> G[ClawHub Adapter<br/>Playwright + Scroll]
        E --> H[Tencent Adapter<br/>Playwright]
        E --> I[SkillHub.club Adapter<br/>HTTP]
    end

    subgraph 数据处理
        F & G & H & I -->|Raw Data| J[Data Normalizer]
        J --> K[Category Mapper]
        K --> L[Deduplicator]
        L -->|写入| M[(PostgreSQL<br/>ScrapedSkill 表)]
    end

    subgraph 基础设施
        N[Rate Limiter<br/>Redis] -.->|限流| F & G & H & I
        O[Progress Tracker<br/>Redis] -.->|进度| D
    end
```

### 关键设计决策

1. **Playwright 而非 Puppeteer**：Playwright 对多浏览器支持更好，API 更现代，且内置等待机制更可靠。4 个站点中 3 个需要 JS 渲染或滚动加载，统一使用 Playwright 简化依赖。

2. **Redis 队列而非 BullMQ**：项目已有 ioredis 依赖，爬取任务并发度低（同时最多 1 个），无需引入额外队列框架。直接用 Redis List + Hash 实现轻量队列即可。

3. **API Routes 而非 Server Actions 触发爬取**：爬取是长时间运行的后台任务，API Route 更适合处理异步任务提交和状态轮询。Server Actions 用于简单的管理操作（如取消任务）。

4. **爬取数据与用户数据完全隔离**：爬取的 Skill 数据存储在独立的 ScrapedSkill 表中，不写入现有 Skill 表，确保爬取系统与用户发布的 Skill 服务完全解耦、互不影响。RawSkillData 表保留原始 JSON，便于问题排查和数据重新处理。

## 组件与接口

### 1. 爬取适配器接口

```typescript
// lib/scraper/types.ts

interface RawSkillItem {
  name: string;
  description?: string;
  author?: string;
  version?: string;
  stars?: number;
  downloads?: number;
  category?: string;
  githubUrl?: string;
  tags?: string[];
  highlighted?: boolean;
  favorites?: number;
  updatedAt?: string;
  sourceUrl: string;
}

interface ScrapeProgress {
  processed: number;
  total: number;
  currentPage?: number;
}

interface ScrapeAdapter {
  source: ScrapeSource;
  scrape(onProgress: (p: ScrapeProgress) => void): AsyncGenerator<RawSkillItem[]>;
  dispose(): Promise<void>;
}

type ScrapeSource = 'skillsmp' | 'clawhub' | 'tencent' | 'skillhub_club';

type JobStatus = 'pending' | 'running' | 'completed' | 'failed';

```

### 2. 各站点适配器实现方案

#### SkillsMP Adapter（skillsmp.com）
- 渲染方式：JS 渲染，需 Playwright
- 数据量：57 万+ skills
- 策略：分页遍历分类列表页，每页提取 skill 卡片信息
- 提取字段：name, description, author, stars, category, favorites, updatedAt, githubUrl
- 分页：URL 参数分页，逐页抓取

#### ClawHub Adapter（clawhub.ai）
- 渲染方式：滚动加载
- 数据量：33,859 skills
- 策略：Playwright 打开列表页，模拟 `window.scrollTo` 触发懒加载，监听网络请求捕获 API 响应数据
- 提取字段：name, version, description, author, highlighted, githubUrl
- 优化：优先拦截 XHR/Fetch 请求直接获取 JSON 数据，避免 DOM 解析

#### Tencent Adapter（skillhub.tencent.com）
- 渲染方式：JS 渲染
- 数据量：2.5 万 skills，数据源自 ClawHub
- 策略：与 SkillsMP 类似，分页遍历
- 提取字段：name, description, category, downloads, stars, version, githubUrl
- 注意：与 ClawHub 数据有大量重叠，去重模块会处理

#### SkillHub.club Adapter（skillhub.club）
- 渲染方式：静态或轻量 JS
- 数据量：较少
- 策略：可用 HTTP 请求 + HTML 解析，如需 JS 渲染则回退到 Playwright
- 提取字段：name, description, githubUrl

### 3. 爬取引擎

```typescript
// lib/scraper/engine.ts

interface ScrapeEngine {
  /** 执行爬取任务 */
  run(jobId: string, sources: ScrapeSource[]): Promise<void>;
  /** 获取任务状态 */
  getJobStatus(jobId: string): Promise<ScrapeJob | null>;
  /** 获取所有任务 */
  listJobs(): Promise<ScrapeJob[]>;
}
```

引擎职责：
- 从 Redis 队列取出任务
- 实例化对应适配器
- 调用适配器的 `scrape()` 方法获取原始数据
- 将原始数据传递给 Data Normalizer → Category Mapper → Deduplicator 管道
- 将最终数据写入 ScrapedSkill 表（不写入 Skill 表）
- 通过 Redis Hash 实时更新任务进度
- 处理错误和断点续爬

### 4. 数据处理管道

```typescript
// lib/scraper/normalizer.ts
interface NormalizedSkill {
  name: string;
  slug: string;
  description: string;
  githubUrl: string | null;
  version: string | null;
  author: string | null;
  categorySlug: string | null;
  ratingAvg: number;
  stars: number;
  downloads: number;
  source: ScrapeSource;
  isComplete: boolean;  // githubUrl 存在则为 true
}

function normalize(raw: RawSkillItem, source: ScrapeSource): NormalizedSkill;

// lib/scraper/category-mapper.ts
function mapCategory(externalCategory: string | null): Promise<string>; // 返回 categoryId

// lib/scraper/deduplicator.ts
interface DedupeResult {
  action: 'insert' | 'skip' | 'merge';
  reason?: string;
}
// 在 ScrapedSkill 表内去重，不与 Skill 表交互
function deduplicate(skill: NormalizedSkill): Promise<DedupeResult>;
```

### 5. Redis 队列与进度追踪

```typescript
// lib/scraper/queue.ts

// Redis Key 设计
// scrape:queue          - List，待执行任务 ID 队列
// scrape:job:{id}       - Hash，任务详情
// scrape:job:{id}:items - List，任务结果条目
// scrape:running        - String，当前运行中的任务 ID（互斥锁）
// scrape:rate:{source}  - String，速率限制时间戳
// scrape:checkpoint:{id} - Hash，断点续爬信息

interface ScrapeQueue {
  enqueue(sources: ScrapeSource[]): Promise<string>; // 返回 jobId
  dequeue(): Promise<string | null>;
  isRunning(): Promise<boolean>;
  updateProgress(jobId: string, progress: Partial<ScrapeJobProgress>): Promise<void>;
  setCheckpoint(jobId: string, source: ScrapeSource, page: number): Promise<void>;
  getCheckpoint(jobId: string, source: ScrapeSource): Promise<number | null>;
}
```

### 6. 速率限制器

```typescript
// lib/scraper/rate-limiter.ts

interface RateLimiter {
  /** 等待直到可以发送请求，返回实际等待时间(ms) */
  acquire(source: ScrapeSource): Promise<number>;
  /** 触发退避（收到 429 时调用） */
  backoff(source: ScrapeSource): Promise<void>;
}
```

每个 source 独立限流，默认间隔 2 秒。收到 429 时指数退避（4s → 8s → 16s → 32s），最大 60 秒。

### 7. API 路由

```
POST /api/admin/scrape/jobs      - 创建爬取任务
GET  /api/admin/scrape/jobs      - 获取任务列表
GET  /api/admin/scrape/jobs/[id] - 获取单个任务详情
GET  /api/admin/scrape/jobs/[id]/results - 获取任务爬取结果
```

所有路由需验证 session.user.role === 'ADMIN'。

### 8. 管理界面组件

```
app/dashboard/scrape/
  page.tsx                    - 爬取管理主页（Server Component，权限校验）
  scrape-client.tsx           - 客户端交互组件
  components/
    job-list.tsx              - 任务列表组件
    job-progress.tsx          - 任务进度组件
    source-selector.tsx       - 数据源选择组件
    result-table.tsx          - 爬取结果表格
```

## 数据模型

### 新增模型

```prisma
// ─── 爬取任务 ───────────────────────────────────────

enum ScrapeSource {
  SKILLSMP
  CLAWHUB
  TENCENT
  SKILLHUB_CLUB
}

enum ScrapeJobStatus {
  PENDING
  RUNNING
  COMPLETED
  FAILED
}

model ScrapeJob {
  id            String          @id @default(cuid())
  sources       ScrapeSource[]
  status        ScrapeJobStatus @default(PENDING)
  startedAt     DateTime?
  completedAt   DateTime?
  totalCount    Int             @default(0)
  processedCount Int            @default(0)
  insertedCount Int             @default(0)
  skippedCount  Int             @default(0)
  mergedCount   Int             @default(0)
  errorMessage  String?
  rawSkillData  RawSkillData[]
  createdAt     DateTime        @default(now())
  updatedAt     DateTime        @updatedAt
}

// ─── 原始爬取数据 ───────────────────────────────────

model RawSkillData {
  id          String       @id @default(cuid())
  jobId       String
  job         ScrapeJob    @relation(fields: [jobId], references: [id], onDelete: Cascade)
  source      ScrapeSource
  sourceUrl   String
  githubUrl   String?
  rawData     Json
  status      String       @default("pending") // pending | imported | skipped | merged | error
  skillId     String?      // 关联到导入后的 ScrapedSkill（如有）
  errorReason String?
  createdAt   DateTime     @default(now())

  @@index([jobId])
  @@index([source])
  @@index([status])
}
```

### Skill 模型：不做任何变更

现有 Skill 模型保持不变，不添加任何字段。爬取数据存储在独立的 ScrapedSkill 表中。

### 新增 ScrapedSkill 模型

```prisma
// ─── 爬取 Skill 数据（独立于用户发布的 Skill 表） ──

model ScrapedSkill {
  id          String       @id @default(cuid())
  name        String
  slug        String       @unique
  description String
  githubUrl   String?
  version     String?
  author      String?
  categoryId  String?
  category    Category?    @relation(fields: [categoryId], references: [id])
  stars       Int          @default(0)
  downloads   Int          @default(0)
  ratingAvg   Float        @default(0)
  source      ScrapeSource
  isPublished Boolean      @default(true)
  isComplete  Boolean      @default(false) // githubUrl 存在则为 true
  rawDataId   String?      // 关联到 RawSkillData（如有）
  createdAt   DateTime     @default(now())
  updatedAt   DateTime     @updatedAt

  @@index([source])
  @@index([slug])
  @@index([name])
}
```

### 数据合并机制：统一 Skill 查询

平台前端（搜索、分类浏览、排行榜等页面）需要同时展示用户发布的 Skill 和爬取导入的 ScrapedSkill。采用**查询时 UNION 合并**策略，不引入额外的物化视图或定期同步任务。

#### 设计决策

| 方案 | 优点 | 缺点 |
| --- | --- | --- |
| 数据库视图（VIEW） | 查询透明，SQL 层面统一 | Prisma 对 VIEW 支持有限，无法直接生成类型 |
| 定期同步到 Skill 表 | 查询简单 | 数据耦合，同步延迟，违背分表初衷 |
| **查询时 UNION（选用）** | 完全解耦，实时性好，Prisma 兼容 | 需要在应用层编写合并逻辑 |

#### 实现方式

```typescript
// lib/actions/unified-skill.ts

interface UnifiedSkill {
  id: string;
  name: string;
  slug: string;
  description: string;
  githubUrl: string | null;
  categoryId: string | null;
  stars: number;
  downloads: number;
  ratingAvg: number;
  source: 'user' | ScrapeSource;  // 'user' 表示用户发布
  isComplete: boolean;
}

/**
 * 统一查询：合并 Skill 表和 ScrapedSkill 表的结果
 * 冷启动阶段 Skill 表为空，全部数据来自 ScrapedSkill
 * 后期用户上传后，两表数据通过应用层 union 合并返回
 */
async function queryUnifiedSkills(params: {
  search?: string;
  categoryId?: string;
  page: number;
  pageSize: number;
  sortBy?: 'downloads' | 'ratingAvg' | 'createdAt';
}): Promise<{ items: UnifiedSkill[]; total: number }>;
```

#### 冷启动策略

- 冷启动阶段（无用户发布数据）：前端页面直接查询 ScrapedSkill 表，无需合并
- 过渡阶段：通过 `queryUnifiedSkills` 合并两表数据，按排序字段统一排序
- 去重：如果 Skill 表和 ScrapedSkill 表中存在同名记录，优先展示用户发布版本（Skill 表），隐藏 ScrapedSkill 中的对应记录

### 数据流转

```mermaid
sequenceDiagram
    participant Admin
    participant API as API Route
    participant Queue as Redis Queue
    participant Engine as Scrape Engine
    participant Adapter as Site Adapter
    participant DB as PostgreSQL

    Admin->>API: POST /api/admin/scrape/jobs
    API->>Queue: enqueue(sources)
    API-->>Admin: { jobId }

    Engine->>Queue: dequeue()
    Queue-->>Engine: jobId

    loop 每个 source
        Engine->>Adapter: scrape()
        loop 每批数据
            Adapter-->>Engine: RawSkillItem[]
            Engine->>DB: 存储 RawSkillData
            Engine->>Engine: normalize → mapCategory → deduplicate
            Engine->>DB: 写入/更新 ScrapedSkill
            Engine->>Queue: updateProgress()
        end
    end

    Engine->>DB: 更新 ScrapeJob 状态
    Admin->>API: GET /api/admin/scrape/jobs/{id}
    API-->>Admin: 任务状态 + 统计
```


## 正确性属性

*属性是一种在系统所有有效执行中都应成立的特征或行为——本质上是关于系统应该做什么的形式化声明。属性是人类可读规范与机器可验证正确性保证之间的桥梁。*

### Property 1: 适配器路由正确性

*For any* 有效的 ScrapeSource 值，适配器路由函数应该返回一个与该 source 对应的 ScrapeAdapter 实例，且该实例的 source 属性与输入一致。

**Validates: Requirements 1.1, 1.2**

### Property 2: 标准化输出结构完整性

*For any* RawSkillItem（包含任意字符串字段组合），normalize 函数应该总是产出一个包含所有必需字段（name, slug, description, source）的 NormalizedSkill 对象，且当 githubUrl 缺失时 isComplete 为 false，存在时为 true。

**Validates: Requirements 2.1, 2.7**

### Property 3: Slug 格式合法性

*For any* 任意字符串作为 skill 名称输入，normalize 生成的 slug 应该只包含小写字母（a-z）、数字（0-9）和连字符（-），且不以连字符开头或结尾。

**Validates: Requirements 2.2**

### Property 4: 分类映射总是返回有效分类

*For any* 外部分类字符串（包括 null、空字符串、无法匹配的随机字符串），Category Mapper 应该总是返回一个有效的 categoryId，无法匹配时回退到"未分类"默认分类。

**Validates: Requirements 2.3, 2.4**

### Property 5: 评分转换范围不变量

*For any* 非负整数 stars 值，转换后的评分应该在 [0, 5] 闭区间内。

**Validates: Requirements 2.5**

### Property 6: HTML 清洗有效性

*For any* 包含 HTML 标签的字符串，经过清洗函数处理后，结果不应包含任何 HTML 标签（即不匹配 `<[^>]+>` 模式）。

**Validates: Requirements 2.6**

### Property 7: 去重器对已存在名称返回 skip

*For any* NormalizedSkill，如果 ScrapedSkill 表中已存在同名记录，Deduplicator 应该返回 action 为 'skip' 的 DedupeResult。

**Validates: Requirements 3.1, 3.2**

### Property 8: 多源去重保留最完整版本

*For any* 两个同名但来自不同 ScrapeSource 的 NormalizedSkill，Deduplicator 应该保留非 null 字段数量更多的那个版本。

**Validates: Requirements 3.3**

### Property 9: 去重统计不变量

*For any* 一组 NormalizedSkill 输入，去重完成后的统计应满足：totalCount == insertedCount + skippedCount + mergedCount。

**Validates: Requirements 3.4**

### Property 10: 队列入队增长

*For any* enqueue 操作，操作前后队列长度差应为 1，且返回的 jobId 非空。

**Validates: Requirements 4.1**

### Property 11: 队列并发互斥

*For any* 时刻，处于 running 状态的 ScrapeJob 数量应该 <= 1。

**Validates: Requirements 4.4**

### Property 12: 错误导致 failed 状态

*For any* 在执行过程中抛出不可恢复异常的 ScrapeJob，其最终状态应为 'failed' 且 errorMessage 非空。

**Validates: Requirements 4.6**

### Property 13: 指数退避时间计算

*For any* 连续 429 响应次数 n（n >= 1），退避时间应等于 min(2^(n+1), 60) 秒。

**Validates: Requirements 5.2**

### Property 14: 断点续爬 round-trip

*For any* jobId 和 source 以及页码 page，setCheckpoint 后 getCheckpoint 应该返回相同的 page 值。

**Validates: Requirements 5.6**

### Property 15: 导入 ScrapedSkill 属性不变量

*For any* 通过爬取导入的 ScrapedSkill 记录，source 字段不应为 null 且 isPublished 应为 true。

**Validates: Requirements 6.3, 6.4**

### Property 16: 非 ADMIN 用户访问拒绝

*For any* 角色不是 ADMIN 的用户（USER 或 DEVELOPER），访问爬取管理 API 或页面时应被拒绝（返回 403 或重定向）。

**Validates: Requirements 7.2, 7.3**

### Property 17: 统一查询合并完整性

*For any* Skill 表和 ScrapedSkill 表中的数据集合（排除同名冲突的情况），统一查询函数返回的结果集应包含两个表中所有 isPublished 为 true 的记录，且不遗漏任何一方的数据。

**Validates: Requirements 6.6**

### Property 18: 同名冲突用户版本优先

*For any* 同时存在于 Skill 表和 ScrapedSkill 表中的同名记录，统一查询函数返回的结果中该名称对应的记录 source 应为 'user'，ScrapedSkill 中的同名记录不应出现在结果中。

**Validates: Requirements 6.7**

## 错误处理

### 网络层错误
| 错误类型 | 处理策略 |
|---------|---------|
| HTTP 429 (Too Many Requests) | 指数退避重试，最大等待 60 秒 |
| HTTP 403 (Forbidden) | 记录 URL，标记需人工检查，跳过 |
| HTTP 5xx | 重试 3 次后跳过，记录错误 |
| 网络超时 | 30 秒超时，重试 3 次后跳过 |
| DNS 解析失败 | 标记 source 不可用，记录错误 |

### 浏览器层错误
| 错误类型 | 处理策略 |
|---------|---------|
| 页面加载超时 | 60 秒超时，重试 2 次后跳过 |
| JS 执行错误 | 捕获并记录，尝试从已加载内容提取数据 |
| 浏览器崩溃 | 重启浏览器实例，从 checkpoint 恢复 |

### 数据层错误
| 错误类型 | 处理策略 |
|---------|---------|
| 数据解析失败 | 记录原始数据到 RawSkillData，status 标记为 error |
| 数据库写入冲突 | 唯一约束冲突时视为重复，执行 skip（在 ScrapedSkill 表内） |
| 分类映射失败 | 回退到"未分类"默认分类 |

### 任务级错误
- 单条数据错误不中断整个任务，记录后继续处理下一条
- 连续 50 条数据错误时暂停任务，标记为 failed，需人工检查
- 进程中断时通过 Redis checkpoint 支持断点续爬

## 测试策略

### 属性测试（Property-Based Testing）

使用 `fast-check` 库（项目已有依赖），每个属性测试运行至少 100 次迭代。

每个测试需标注对应的设计属性：
```
// Feature: skill-scraping, Property {N}: {property_text}
```

属性测试覆盖范围：
- **数据标准化**：Property 2（输出结构）、Property 3（slug 格式）、Property 5（评分范围）、Property 6（HTML 清洗）
- **去重逻辑**：Property 7（名称匹配跳过）、Property 8（多源保留最完整）、Property 9（统计不变量）
- **队列管理**：Property 10（入队增长）、Property 11（并发互斥）
- **速率控制**：Property 13（退避时间计算）
- **数据存储**：Property 14（checkpoint round-trip）、Property 15（ScrapedSkill 导入属性不变量）
- **权限控制**：Property 16（非 ADMIN 拒绝）
- **数据合并**：Property 17（统一查询合并完整性）、Property 18（同名冲突用户版本优先）

### 单元测试

单元测试聚焦于具体示例和边界条件，避免与属性测试重复：
- 各适配器对已知 HTML 结构的解析（mock HTML）
- 分类映射的具体映射表验证
- HTTP 403 响应的处理行为（5.4）
- 连续失败 3 次的跳过行为（5.3）
- ADMIN 用户可以访问管理页面（7.1）

### 集成测试

- 完整的爬取管道：RawSkillItem → normalize → mapCategory → deduplicate → ScrapedSkill 写入
- API 路由的权限校验和响应格式
- Redis 队列的任务生命周期

### 测试配置

```typescript
// vitest.config.ts 中已有配置，属性测试文件放在 __tests__/ 目录
// 命名规范：__tests__/scrape-{feature}.property.test.ts
// 使用 fast-check 的 fc.assert + fc.property，numRuns: 100
```
