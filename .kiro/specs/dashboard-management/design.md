# 技术设计文档：Dashboard 管理面板重构

## 概述

将现有 Dashboard 从单页概览 + 独立子页面的结构，重构为左侧 Sidebar + 右侧 Content Area 的统一管理面板布局。整合收藏、订阅、Skill 发布管理、爬取管理等功能模块，并新增 Skill zip 包上传、版本升级、停止发布等生命周期管理能力。

核心设计决策：
- 使用 Next.js App Router 的嵌套 Layout 实现 Sidebar + Content Area 布局
- 各功能模块作为 `app/dashboard/` 下的子路由，共享 Dashboard Layout
- Skill 管理从 `/publish` 迁移到 `/dashboard/skills`，复用现有 Server Actions
- zip 上传通过 API Route 处理，使用 presigned URL 或直接上传到服务器存储
- 角色权限在 Layout 层和各页面层双重校验

## 架构

### 路由结构

```text
app/dashboard/
├── layout.tsx              ← 新增：Sidebar + Content Area 布局
├── page.tsx                ← 重构：概览页（统计摘要）
├── favorites/
│   └── page.tsx            ← 迁移：收藏管理
├── subscriptions/
│   └── page.tsx            ← 迁移：订阅管理
├── skills/                 ← 从 publish/ 迁移 + 增强
│   ├── page.tsx            ← 复用 publish/page.tsx + 增加状态筛选和发布控制
│   ├── new/
│   │   ├── page.tsx        ← 复用 publish/new/page.tsx
│   │   └── editor/
│   │       └── page.tsx    ← 复用 publish/editor/page.tsx
│   └── [id]/
│       └── page.tsx        ← 复用 publish/[id]/edit/ + 增加 zip 上传和发布控制
├── scrape/
│   └── page.tsx            ← 迁移：爬取管理（Admin only）
└── profile/
    └── page.tsx            ← 新增：用户信息管理（所有角色）
```

### 整体架构图

```mermaid
graph TB
    subgraph Dashboard Layout
        Sidebar[Sidebar 导航]
        Content[Content Area]
    end

    Sidebar --> Overview[概览页]
    Sidebar --> Favorites[收藏管理]
    Sidebar --> Subscriptions[订阅管理]
    Sidebar --> Skills[Skill 管理]
    Sidebar --> Scrape[爬取管理]
    Sidebar --> Profile[用户设置]

    Skills --> SkillList[Skill 列表]
    Skills --> SkillDetail[Skill 详情]
    SkillDetail --> VersionMgmt[版本管理]
    SkillDetail --> ZipUpload[Zip 上传]
    SkillDetail --> PublishControl[发布控制]

    subgraph Server Actions
        SA1[lib/actions/publish.ts]
        SA2[lib/actions/version.ts]
        SA3[lib/actions/favorite.ts]
        SA4[lib/actions/subscription.ts]
        SA5[lib/actions/profile.ts]
    end

    subgraph API Routes
        API1[/api/upload - zip 上传]
        API2[/api/admin/scrape/* - 爬取]
    end

    VersionMgmt --> SA2
    ZipUpload --> API1
    PublishControl --> SA1
    Profile --> SA5
```

### 复用与迁移策略

本次重构充分复用 `app/publish/` 下的现有 Skill 发布管理代码，避免重复实现。以下按"直接复用"、"增强复用"、"新建"三类明确标注。

#### 直接复用（不修改）

| 文件 | 说明 |
| ---- | ---- |
| `lib/actions/publish.ts` | `publishSkill()` — 发布新 Skill（含验证、embedding、安全扫描），逻辑完整无需改动 |
| `lib/actions/version.ts` | `submitNewVersion()` + `rollbackVersion()` — 版本提交与回滚，逻辑完整无需改动 |

> 注意：`publish.ts` 和 `version.ts` 中的 `revalidatePath` 调用路径（如 `/publish`、`/publish/${skillId}/edit`）需在迁移后追加新路径的 revalidate，但 Server Action 本身逻辑不变。可通过在调用侧额外调用 `revalidatePath` 解决，无需修改原文件。

#### 增强复用（迁移 + 扩展）

| 现有文件 | 迁移目标 | 增强内容 |
| ---- | ---- | ---- |
| `app/publish/page.tsx` → Skill 列表页 | `app/dashboard/skills/page.tsx` | 1. 移除外层 `max-w-4xl` 容器（由 Dashboard Layout 控制）<br>2. 新增状态筛选 Tab（已发布/草稿/已停止）<br>3. 每行增加"停止发布"/"重新发布"操作按钮<br>4. 链接路径从 `/publish/...` 改为 `/dashboard/skills/...` |
| `app/publish/[id]/edit/page.tsx` → Skill 编辑页 Server Component | `app/dashboard/skills/[id]/page.tsx` | 1. 移除外层容器<br>2. 查询增加 `isPublished` 字段用于渲染发布状态控制按钮 |
| `app/publish/[id]/edit/edit-client.tsx` → 编辑客户端组件 | `app/dashboard/skills/[id]/skill-detail-client.tsx` | 1. 新增 `ZipUpload` 组件区域（在版本提交表单下方）<br>2. 新增"停止发布"/"重新发布"按钮区域<br>3. 版本历史列表增加 `packageUrl` 展示 |
| `app/publish/new/page.tsx` → 简单粘贴发布 | `app/dashboard/skills/new/page.tsx` | 1. 移除外层容器<br>2. 增加入口选择（简单粘贴 / Monaco 编辑器）<br>3. 发布成功后跳转路径改为 `/dashboard/skills` |
| `app/publish/editor/page.tsx` → Monaco 在线编辑器 | `app/dashboard/skills/new/editor/page.tsx` | 1. 发布成功后跳转路径改为 `/dashboard/skills`<br>2. 适配 Dashboard Layout 高度计算 |

#### 新建

| 文件 | 说明 |
| ---- | ---- |
| `app/dashboard/layout.tsx` | Sidebar + Content Area 双栏布局 |
| `components/dashboard/sidebar.tsx` | 导航菜单组件（角色动态显示） |
| `components/dashboard/zip-upload.tsx` | Zip 拖拽上传组件（进度、校验、重试） |
| `app/api/upload/route.ts` | Zip 文件上传 API Route |
| `lib/actions/profile.ts` | `updateProfile()` + `changePassword()` |
| `app/dashboard/profile/page.tsx` + `profile-client.tsx` | 用户信息管理页 |
| `app/publish/page.tsx`（保留为重定向） | 旧路径 `/publish` → `/dashboard/skills` 的 redirect |

#### 旧路径重定向

迁移完成后，`app/publish/` 下的原始页面改为重定向，确保旧链接和书签兼容：

```typescript
// app/publish/page.tsx — 替换为重定向
import { redirect } from "next/navigation"
export default function PublishPage() {
  redirect("/dashboard/skills")
}

// app/publish/new/page.tsx
import { redirect } from "next/navigation"
export default function PublishNewPage() {
  redirect("/dashboard/skills/new")
}

// app/publish/editor/page.tsx
import { redirect } from "next/navigation"
export default function EditorPage() {
  redirect("/dashboard/skills/new/editor")
}

// app/publish/[id]/edit/page.tsx
import { redirect } from "next/navigation"
export default function EditSkillPage({ params }: { params: { id: string } }) {
  redirect(`/dashboard/skills/${params.id}`)
}
```

#### 迁移依赖关系图

```mermaid
graph LR
    subgraph 直接复用
        A1[lib/actions/publish.ts]
        A2[lib/actions/version.ts]
    end

    subgraph 增强复用
        B1[publish/page.tsx] -->|迁移| C1[dashboard/skills/page.tsx]
        B2[publish/new/page.tsx] -->|迁移| C2[dashboard/skills/new/page.tsx]
        B3[publish/editor/page.tsx] -->|迁移| C3[dashboard/skills/new/editor/page.tsx]
        B4[publish/id/edit/page.tsx] -->|迁移| C4[dashboard/skills/id/page.tsx]
        B5[publish/id/edit/edit-client.tsx] -->|迁移| C5[dashboard/skills/id/skill-detail-client.tsx]
    end

    subgraph 新建
        D1[dashboard/layout.tsx]
        D2[components/dashboard/sidebar.tsx]
        D3[components/dashboard/zip-upload.tsx]
        D4[api/upload/route.ts]
        D5[lib/actions/profile.ts]
    end

    C1 --> A1
    C4 --> A2
    C5 --> A2
    C5 --> D3
    D3 --> D4
```

## 组件与接口

### 1. Dashboard Layout (`app/dashboard/layout.tsx`)

Server Component，负责：
- 认证校验（未登录重定向到 `/auth/login`）
- 获取用户角色信息
- 渲染 Sidebar + Content Area 双栏布局
- 将用户角色传递给 Sidebar 组件

```typescript
interface DashboardLayoutProps {
  children: React.ReactNode
}
```

### 2. Sidebar 组件 (`components/dashboard/sidebar.tsx`)

Client Component，负责：
- 展示用户信息（头像、名称、角色）
- 渲染导航菜单项（根据角色动态显示）
- 高亮当前激活菜单项（基于 `usePathname()`）
- 响应式：桌面端固定侧边栏，移动端（<768px）折叠为抽屉式菜单

```typescript
interface SidebarProps {
  user: {
    name: string | null
    email: string | null
    image: string | null
    role: string
  }
}

// 菜单项配置
interface MenuItem {
  href: string
  label: string
  icon: LucideIcon
  roles?: string[]  // 为空表示所有角色可见
}

// 新增菜单项：用户设置
// { href: '/dashboard/profile', label: '用户设置', icon: UserCog }  // roles 为空，所有角色可见
```

### 3. Skill 列表页 (`app/dashboard/skills/page.tsx`)

Server Component，查询当前用户的所有 Skill 并展示列表。

```typescript
// 查询参数
interface SkillListQuery {
  status?: 'published' | 'draft' | 'unpublished'  // 筛选条件
}
```

### 4. Skill 详情管理页 (`app/dashboard/skills/[id]/page.tsx`)

Server Component + Client Component 混合，包含：
- 版本历史列表
- 新版本提交表单（复用 `submitNewVersion`）
- zip 包上传区域
- 停止发布 / 重新发布按钮

### 5. Zip 上传组件 (`components/dashboard/zip-upload.tsx`)

Client Component，负责：
- 拖拽上传和点击选择
- 文件格式和大小校验（.zip, ≤50MB）
- 上传进度展示
- 错误处理和重试

```typescript
interface ZipUploadProps {
  skillId: string
  versionId: string
  currentPackageUrl?: string | null
  onUploadComplete: (url: string) => void
}
```

### 6. 停止发布 / 重新发布 Action

新增 Server Action：

```typescript
// lib/actions/publish.ts 中新增
async function toggleSkillPublish(skillId: string): Promise<{ success?: boolean; error?: string }>
```

### 7. Zip 上传 API Route (`app/api/upload/route.ts`)

处理 zip 文件上传，校验格式和大小，存储文件并返回 URL。

```typescript
// POST /api/upload
// Content-Type: multipart/form-data
// Body: { file: File, skillId: string, versionId: string }
// Response: { url: string } | { error: string }
```

### 8. 用户信息管理页 (`app/dashboard/profile/page.tsx`)

Server Component + Client Component 混合，包含两个独立区域：

- Basic_Info_Section：用户名、邮箱编辑 + 独立保存按钮
- Password_Section：当前密码、新密码、确认密码 + 独立修改密码按钮

```typescript
// app/dashboard/profile/profile-client.tsx
interface ProfileClientProps {
  user: {
    id: string
    name: string | null
    email: string
  }
}
```

### 9. 用户信息 Server Actions (`lib/actions/profile.ts`)

```typescript
// 更新基本信息（用户名、邮箱）
async function updateProfile(data: {
  name: string
  email: string
}): Promise<{ success?: boolean; error?: string }>

// 修改密码
async function changePassword(data: {
  currentPassword: string
  newPassword: string
  confirmPassword: string
}): Promise<{ success?: boolean; error?: string }>
```

`updateProfile` 逻辑：
- 校验 session，获取当前用户 ID
- 校验邮箱唯一性（排除自身）
- 更新 User.name 和 User.email

`changePassword` 逻辑：
- 校验 session，获取当前用户 ID
- 验证 newPassword === confirmPassword
- 使用 bcryptjs.compare 验证 currentPassword
- 使用 bcryptjs.hash 加密新密码后更新 User.password

## 数据模型

### 现有模型变更

无需修改 Prisma Schema。现有模型已满足需求：

- `Skill.isPublished` — 控制发布/停止发布状态
- `SkillVersion.packageUrl` — 已有字段，存储 zip 包 URL
- `SkillVersion.isActive` — 标识当前活跃版本
- `SecurityReport` — 安全扫描结果
- `User.name` / `User.email` / `User.password` — 用户信息管理所需字段，已存在

### 数据查询模式

**概览页统计：**
```typescript
// 并行查询
const [favoriteCount, publishedCount, subscriptionCount] = await Promise.all([
  prisma.favorite.count({ where: { userId } }),
  prisma.skill.count({ where: { authorId: userId } }),
  prisma.subscription.count({ where: { userId } }),
])
```

**Skill 列表（带筛选）：**
```typescript
const skills = await prisma.skill.findMany({
  where: {
    authorId: userId,
    ...(status === 'published' ? { isPublished: true } : {}),
    ...(status === 'draft' ? { isPublished: false } : {}),
  },
  include: {
    versions: { orderBy: { createdAt: 'desc' }, take: 1 },
    _count: { select: { ratings: true } },
  },
  orderBy: { updatedAt: 'desc' },
})
```

**Skill 详情 + 版本历史：**
```typescript
const skill = await prisma.skill.findUnique({
  where: { id: skillId, authorId: userId },
  include: {
    versions: {
      orderBy: { createdAt: 'desc' },
      include: { securityReport: true },
    },
  },
})
```



## 正确性属性

*属性是在系统所有有效执行中都应成立的特征或行为——本质上是对系统应做什么的形式化陈述。属性是人类可读规范与机器可验证正确性保证之间的桥梁。*

### Property 1: 角色决定菜单可见性

*For any* UserRole（USER / DEVELOPER / ADMIN），Sidebar 渲染的菜单项集合应严格匹配该角色的权限规则：USER 只能看到概览、收藏、订阅、用户设置；DEVELOPER 额外看到 Skill 管理；ADMIN 额外看到 Skill 管理和爬取管理。

**Validates: Requirements 1.3, 1.7, 2.5, 7.1, 7.3, 8.1**

### Property 2: 路径决定高亮菜单项

*For any* 有效的 Dashboard 子路径（如 `/dashboard/favorites`、`/dashboard/skills`），Sidebar 中有且仅有一个菜单项被标记为激活状态，且该菜单项的 href 与当前路径匹配。

**Validates: Requirements 1.5**

### Property 3: Skill 列表归属正确性

*For any* userId，通过 Skill 管理模块查询返回的 Skill 列表中，每个 Skill 的 authorId 都等于该 userId。

**Validates: Requirements 2.1**

### Property 4: Skill 列表状态筛选正确性

*For any* Skill 列表和筛选条件（published / draft / unpublished），筛选结果中所有 Skill 的 isPublished 状态都匹配筛选条件。

**Validates: Requirements 2.4**

### Property 5: Zip 文件校验正确性

*For any* 文件名和文件大小组合，校验函数应接受扩展名为 `.zip` 且大小 ≤ 50MB 的文件，拒绝所有其他情况，并返回对应的错误信息。

**Validates: Requirements 3.2, 3.3**

### Property 6: 版本号比较正确性

*For any* 两个 semver 版本号 a 和 b，版本比较函数应正确判断 a > b、a < b 或 a === b，且满足传递性（若 a > b 且 b > c，则 a > c）。

**Validates: Requirements 4.3**

### Property 7: 版本列表排序不变量

*For any* 版本历史列表，排序后相邻元素应满足 createdAt[i] >= createdAt[i+1]（倒序），且列表中有且仅有一个版本的 isActive 为 true。

**Validates: Requirements 4.2**

### Property 8: 发布状态切换 Round-Trip

*For any* Skill，执行停止发布后 isPublished 应为 false，再执行重新发布后 isPublished 应恢复为 true。即 togglePublish(togglePublish(skill)) 的 isPublished 状态等于原始状态。

**Validates: Requirements 5.3, 5.6**

### Property 9: 发布状态决定操作按钮

*For any* Skill，当 isPublished 为 true 时应显示"停止发布"按钮且隐藏"重新发布"按钮；当 isPublished 为 false 时应显示"重新发布"按钮且隐藏"停止发布"按钮。两个按钮互斥。

**Validates: Requirements 5.1, 5.5**

### Property 10: 概览统计一致性

*For any* 用户数据集（收藏、发布的 Skill、订阅），概览页展示的统计数字应分别等于该用户在 Favorite、Skill、Subscription 表中的实际记录数。

**Validates: Requirements 6.3**

### Property 11: 基本信息更新 Round-Trip

*For any* 合法的用户名和未被占用的邮箱，执行 updateProfile 后再查询数据库，返回的 name 和 email 应与提交的值一致。

**Validates: Requirements 8.3, 8.4, 8.5, 8.11**

### Property 12: 密码修改 Round-Trip

*For any* 合法的新密码，执行 changePassword（提供正确的当前密码）后，使用新密码调用 bcryptjs.compare 应返回 true，使用旧密码应返回 false。

**Validates: Requirements 8.6, 8.7, 8.8, 8.12**

### Property 13: 邮箱唯一性约束

*For any* 已被其他用户占用的邮箱，执行 updateProfile 应返回错误且数据库中该用户的邮箱保持不变。

**Validates: Requirements 8.13**

### Property 14: 密码验证失败不变量

*For any* 错误的当前密码，执行 changePassword 应返回错误且数据库中该用户的密码哈希保持不变。

**Validates: Requirements 8.9**

### Property 15: 两个保存操作互不影响

*For any* 基本信息保存和密码修改操作，执行 updateProfile 不应改变用户密码，执行 changePassword 不应改变用户名和邮箱。

**Validates: Requirements 8.2, 8.4, 8.7**

## 错误处理

| 场景 | 处理方式 |
|------|---------|
| 未登录访问 Dashboard | 重定向到 `/auth/login` |
| 非 DEVELOPER/ADMIN 访问 Skill 管理 | 隐藏菜单项 + 页面层返回权限不足提示 |
| 非 ADMIN 访问爬取管理 | 隐藏菜单项 + 页面层返回权限不足提示 |
| Zip 文件格式错误 | 客户端校验，显示"仅支持 .zip 格式" |
| Zip 文件超过 50MB | 客户端校验，显示"文件大小不能超过 50MB" |
| Zip 上传网络错误 | 显示错误信息 + 重试按钮 |
| 版本号不大于当前版本 | 显示"新版本号必须大于当前版本 X.Y.Z" |
| 版本号已存在 | 显示"版本 X.Y.Z 已存在" |
| 安全扫描高风险 | 阻止发布，显示风险详情列表 |
| Skill 不存在或非本人所有 | 返回 404 或权限不足提示 |
| 数据库操作失败 | 显示通用错误提示，允许重试 |
| 当前密码验证失败 | 显示"当前密码不正确" |
| 新密码与确认密码不一致 | 客户端校验，显示"两次输入的密码不一致" |
| 修改后的邮箱已被占用 | 显示"该邮箱已被注册" |
| 用户名或邮箱为空 | 客户端校验，显示必填提示 |

## 测试策略

### 属性测试（Property-Based Testing）

使用 `fast-check` 库，每个属性测试最少 100 次迭代。

适用属性：
- Property 1: 生成随机 UserRole，验证菜单可见性
- Property 3: 生成随机 userId 和 Skill 列表，验证归属过滤
- Property 4: 生成随机 Skill 列表和筛选条件，验证筛选正确性
- Property 5: 生成随机文件名和文件大小，验证校验函数
- Property 6: 生成随机 semver 版本号对，验证比较函数
- Property 7: 生成随机版本列表，验证排序不变量
- Property 8: 生成随机 Skill 状态，验证 toggle round-trip
- Property 9: 生成随机 isPublished 状态，验证按钮互斥
- Property 10: 生成随机用户数据集，验证统计一致性
- Property 11: 生成随机用户名和邮箱，验证 updateProfile round-trip
- Property 12: 生成随机密码，验证 changePassword round-trip
- Property 13: 生成已占用邮箱，验证唯一性约束
- Property 14: 生成错误密码，验证密码不变
- Property 15: 分别执行两种保存操作，验证互不影响

每个测试需标注：
```
// Feature: dashboard-management, Property {N}: {property_text}
```

### 单元测试

- Sidebar 组件渲染：验证各角色下的菜单项（含用户设置对所有角色可见）
- Zip 校验函数：边界值（0 字节、50MB、50MB+1）
- 版本号解析和比较：特殊格式（pre-release、build metadata）
- toggleSkillPublish action：权限校验、状态切换
- updateProfile action：邮箱唯一性校验、字段更新
- changePassword action：当前密码验证、新密码一致性校验、密码哈希更新

### 集成测试

- Zip 上传 API：文件存储和 SkillVersion.packageUrl 更新
- 新版本提交 + 安全扫描触发
- 旧路径兼容性路由
