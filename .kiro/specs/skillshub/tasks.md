# 实现计划：SkillsHub - AI Agent Skills 市场

## 概述

基于 Next.js 14 App Router 全栈方案，采用 Docker Compose 统一管理开发/生产环境，逐步实现语义搜索、分类浏览、Skill 发布管理、CLI 工具等核心功能。任务按基础设施 → 核心数据层 → 页面功能 → 高级功能的顺序递进构建。

## Tasks

- [x] 1. 项目初始化与基础设施搭建
  - [x] 1.1 初始化 Next.js 14 项目并配置 Docker Compose
    - 创建 Next.js 14 App Router 项目，配置 pnpm、TypeScript、Tailwind CSS
    - 编写 `docker-compose.yml`：app（Next.js）、postgres（pgvector/pgvector:pg16）、redis（redis:7-alpine）、minio（本地模拟 OBS）
    - 编写多阶段 `Dockerfile`（deps → builder → runner）
    - 创建 `.env.example` 和 `.env` 模板，包含数据库、Redis、MinIO/OBS 连接配置
    - 配置 Nginx 反向代理基础配置（`nginx/conf.d/default.conf`）
    - _需求: 15.1, 15.2_

  - [x] 1.2 配置 Prisma ORM 与数据库 Schema
    - 安装 Prisma，初始化 `prisma/schema.prisma`
    - 定义所有数据模型：User、Skill、SkillVersion、Category、Rating、Favorite、Subscription、SecurityReport、SkillStack、StackItem、ProMembership、Team、TeamMember
    - 配置 pgvector 扩展（`Unsupported("vector(1536)")`）
    - 编写 `lib/db.ts` Prisma 客户端单例
    - 执行 `prisma migrate dev` 生成初始迁移
    - _需求: 5.1, 6.2, 11.1_

  - [x] 1.3 配置 NextAuth.js v5 认证
    - 安装 NextAuth.js v5，创建 `lib/auth.ts` 配置文件
    - 实现邮箱注册/登录（Credentials Provider）
    - 实现 GitHub OAuth 登录（GitHub Provider）
    - 配置 Prisma Adapter 关联 User/Account 模型
    - 创建 `app/api/auth/[...nextauth]/route.ts`
    - 实现 `middleware.ts` 保护需要认证的路由（dashboard、publish）
    - _需求: 11.1, 11.2_

  - [x] 1.4 配置 shadcn/ui 与 Terminal-Modern Fusion 主题
    - 初始化 shadcn/ui，配置深色主题为默认
    - 定义全局 CSS 变量：背景色 `#0a0a0a`、主色调绿色 `#22c55e`、蓝色 `#3b82f6`、紫色 `#a855f7`
    - 配置字体：JetBrains Mono（代码区域）、Inter + 思源黑体（正文）
    - 创建终端风格基础组件：`components/terminal/terminal-window.tsx`（终端窗口容器，含标题栏圆点）
    - _需求: 15.1, 15.3_

- [x] 2. 检查点 - 基础设施验证
  - 确保 `docker compose up` 能正常启动所有服务，数据库迁移成功，认证流程可用。如有问题请向用户确认。

- [x] 3. 全局布局与导航
  - [x] 3.1 实现根布局与全局导航栏
    - 创建 `app/layout.tsx`：深色主题、字体加载、Session Provider
    - 实现 `components/navbar.tsx`：毛玻璃深色背景（`backdrop-blur`）、固定顶部
    - 导航栏包含：SkillsHub Logo、搜索框（终端 `$` 前缀）、分类、榜单、Stacks、登录/用户头像
    - 响应式：桌面端完整导航，移动端汉堡菜单 + 底部 Tab 导航
    - _需求: 15.2, 15.3_

  - [x] 3.2 实现加载骨架屏与错误边界
    - 创建 `app/loading.tsx` 全局加载骨架屏（终端风格闪烁动画）
    - 创建 `app/error.tsx` 全局错误边界（终端风格错误提示，含重试按钮）
    - 创建 `app/not-found.tsx` 404 页面（终端风格 `$ skillshub find page > Error: Page not found`）
    - _需求: 15.4_

- [x] 4. 首页实现
  - [x] 4.1 实现终端模拟器 Hero 组件
    - 创建 `components/terminal/terminal-hero.tsx`：实现 `TerminalHeroProps` 接口
    - 实现打字机效果、光标闪烁动画、命令逐行输出
    - 展示示例搜索和安装命令的动画演示
    - _需求: 15.1_

  - [x] 4.2 实现首页页面组件
    - 创建 `app/page.tsx`：Server Component，组合 Hero、搜索框、热门分类、精选 Skills、推荐 Stacks
    - 热门分类区域：代码注释风格标题（`// ─── 热门分类`），卡片悬浮发光效果
    - 精选 Skills 区域：Skill 卡片网格（终端窗口风格边框）
    - 推荐 Stacks 区域：横向滚动卡片，展示 Stack 名称、描述、包含 Skill 数量
    - 通过 Server Action 从数据库获取首页数据
    - _需求: 15.1, 9.1_

  - [x] 4.3 实现 SkillCard 组件
    - 创建 `components/skill-card.tsx`：实现 `SkillCardProps` 接口
    - 终端窗口标题栏风格（绿色圆点 + skill-name + 版本号）
    - 展示：作者、描述摘要、支持的 Agent 标签、下载量、评分、安全状态
    - 底部安装命令（点击复制到剪贴板）
    - 支持 `grid` 和 `list` 两种变体
    - _需求: 1.2, 5.1_

- [x] 5. 语义搜索
  - [x] 5.1 实现搜索后端逻辑
    - 创建 `lib/search.ts`：封装 pgvector 语义搜索逻辑
    - 实现 `generateEmbedding(text: string)`：调用 OpenAI Embeddings API 生成 1536 维向量
    - 实现 `searchSkills(query, page, limit)`：向量相似度查询 + 关键词回退搜索
    - 创建 `app/api/search/route.ts`：GET 接口，返回 `SearchResponse` 格式
    - 实现 Redis 缓存搜索结果（TTL 5 分钟）
    - _需求: 1.1, 1.2_

  - [x] 5.2 属性测试：搜索结果按相关度排序
    - **Property 1: 搜索结果按相关度排序**
    - **验证: 需求 1.1**

  - [x] 5.3 属性测试：搜索结果数据完整性
    - **Property 2: 搜索结果数据完整性**
    - **验证: 需求 1.2**

  - [x] 5.4 实现搜索栏组件与搜索建议
    - 创建 `components/search-bar.tsx`：实现 `SearchBarProps` 接口
    - 终端风格输入框（`$ search >` 前缀）
    - 实现防抖实时搜索建议下拉列表（`app/api/search/suggestions/route.ts`）
    - _需求: 1.4_

  - [x] 5.5 属性测试：搜索建议响应
    - **Property 3: 搜索建议响应**
    - **验证: 需求 1.4**

  - [x] 5.6 实现搜索结果页
    - 创建 `app/search/page.tsx`：展示搜索结果列表，支持分页
    - 无结果时展示"未找到匹配结果"提示并推荐相关分类
    - _需求: 1.1, 1.3_

- [x] 6. 分类浏览
  - [x] 6.1 实现分类数据层与种子数据
    - 创建 `prisma/seed.ts`：插入初始分类树（写作、编程、设计、数据、工具等顶级分类及子分类）
    - 实现分类 Server Actions：获取分类树、获取分类下 Skills
    - _需求: 2.1, 2.4_

  - [x] 6.2 实现分类浏览页面
    - 创建 `components/category-tree.tsx`：实现 `CategoryTreeProps` 接口，代码目录树风格（📂 展开/折叠）
    - 创建 `app/categories/page.tsx`：展示所有顶级分类及 Skill 数量
    - 创建 `app/categories/[slug]/page.tsx`：展示分类下 Skill 列表，支持排序（下载量、评分、最新更新）
    - 支持多级分类导航
    - _需求: 2.1, 2.2, 2.3, 2.4_

  - [x] 6.3 属性测试：分类 Skill 归属正确性
    - **Property 4: 分类 Skill 归属正确性**
    - **验证: 需求 2.1, 2.2**

  - [x] 6.4 属性测试：列表排序正确性
    - **Property 5: 列表排序正确性**
    - **验证: 需求 2.3, 3.1**

  - [x] 6.5 属性测试：分类树层级一致性
    - **Property 6: 分类树层级一致性**
    - **验证: 需求 2.4**

- [x] 7. 热门榜单
  - [x] 7.1 实现榜单后端与页面
    - 创建 `app/api/rankings/route.ts`：GET 接口，支持 dimension 参数（downloads/rating/newest），limit 默认 50
    - 创建 `components/ranking-list.tsx`：实现 `RankingListProps` 接口，前三名高亮
    - 创建 `app/rankings/page.tsx`：Tab 切换三种榜单维度（🔥 下载量、⭐ 评分、🆕 最新发布）
    - 实现 Redis 缓存榜单数据（TTL 1 小时）
    - _需求: 3.1, 3.2, 3.3_

  - [x] 7.2 属性测试：榜单数据完整性
    - **Property 7: 榜单数据完整性**
    - **验证: 需求 3.2**

- [x] 8. 检查点 - 核心浏览功能验证
  - 确保搜索、分类浏览、榜单页面均可正常访问和交互，数据展示正确。如有问题请向用户确认。

- [x] 9. Skill 详情页
  - [x] 9.1 实现 Skill 详情页面
    - 创建 `app/skills/[id]/page.tsx`：Server Component，展示完整 Skill 信息
    - 终端窗口风格头部：名称、版本、作者、更新日期、下载量、评分、安全状态
    - 安装命令区域：Tab 切换不同 Agent 的安装命令，点击复制
    - Markdown 渲染描述和使用示例
    - 依赖说明区域：运行环境、API Key 要求
    - 安全报告摘要：风险等级、具体检查项
    - 版本历史列表
    - 支持的 Agent 类型列表
    - _需求: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6_

  - [x] 9.2 属性测试：Skill 详情数据完整性
    - **Property 9: Skill 详情数据完整性**
    - **验证: 需求 5.1, 5.2, 5.3, 5.4, 5.6, 12.3**

  - [x] 9.3 属性测试：安装命令生成正确性
    - **Property 10: 安装命令生成正确性**
    - **验证: 需求 5.5**

- [x] 10. 用户认证页面与个人中心
  - [x] 10.1 实现认证页面
    - 创建 `app/auth/login/page.tsx`：邮箱登录表单 + GitHub OAuth 按钮
    - 创建 `app/auth/register/page.tsx`：邮箱注册表单
    - 终端风格表单设计
    - _需求: 11.1, 11.2_

  - [x] 10.2 属性测试：注册登录 round-trip
    - **Property 23: 注册登录 round-trip**
    - **验证: 需求 11.1**

  - [x] 10.3 实现个人中心
    - 创建 `app/dashboard/page.tsx`：展示用户概览（收藏数、发布数、安装记录）
    - 创建 `app/dashboard/favorites/page.tsx`：收藏的 Skill 列表，支持取消收藏
    - 实现收藏 Server Action：添加/移除收藏
    - 实现评分 Server Action：提交评分并更新 Skill 平均评分
    - _需求: 11.3, 11.4, 11.5_

  - [x] 10.4 属性测试：收藏 add/remove round-trip
    - **Property 25: 收藏 add/remove round-trip**
    - **验证: 需求 11.4**

  - [x] 10.5 属性测试：评分平均值数学正确性
    - **Property 26: 评分平均值数学正确性**
    - **验证: 需求 11.5**

  - [x] 10.6 属性测试：个人中心数据一致性
    - **Property 24: 个人中心数据一致性**
    - **验证: 需求 11.3**

- [x] 11. Skill 发布与版本管理
  - [x] 11.1 实现 SKILL_MD 验证器
    - 创建 `lib/validators.ts`：实现 SKILL_MD 格式验证
    - 验证必填字段（name、version、description 等）
    - 验证 semver 版本格式
    - 返回错误列表（含行号和修正建议）
    - _需求: 6.1, 6.5_

  - [x] 11.2 属性测试：SKILL_MD 验证 round-trip
    - **Property 11: SKILL_MD 验证 round-trip**
    - **验证: 需求 6.1, 6.5, 7.3**

  - [x] 11.3 实现 Skill 发布流程
    - 创建 `app/publish/new/page.tsx`：发布表单页面
    - 实现发布 Server Action：验证 SKILL_MD → 生成 embedding → 上传到 OBS/MinIO → 创建 Skill + Version 记录 → 触发安全扫描
    - 创建 `app/publish/page.tsx`：Developer 的 Skill 管理列表
    - _需求: 6.1, 6.4_

  - [x] 11.4 实现版本管理
    - 创建 `app/publish/[id]/edit/page.tsx`：编辑 Skill 信息、提交新版本
    - 实现新版本提交 Server Action：创建 SkillVersion 记录，保留历史版本
    - 实现版本回滚 Server Action：将指定历史版本设为活跃版本
    - _需求: 6.2, 6.3_

  - [x] 11.5 属性测试：版本历史保留
    - **Property 12: 版本历史保留**
    - **验证: 需求 6.2**

  - [x] 11.6 属性测试：版本回滚正确性
    - **Property 13: 版本回滚正确性**
    - **验证: 需求 6.3**

- [x] 12. 安全扫描
  - [x] 12.1 实现安全扫描模块
    - 创建 `lib/security.ts`：实现安全扫描逻辑
    - 扫描项：恶意代码检测、敏感权限检查、依赖安全检查
    - 生成 SecurityReport 记录（风险等级 LOW/MEDIUM/HIGH + 具体风险项）
    - 高风险时阻止发布（isPublished 保持 false）
    - _需求: 12.1, 12.2, 12.3, 12.4, 6.4_

  - [x] 12.2 属性测试：发布触发安全扫描
    - **Property 14: 发布触发安全扫描**
    - **验证: 需求 6.4, 12.1, 12.2**

  - [x] 12.3 属性测试：高风险阻止发布
    - **Property 15: 高风险阻止发布**
    - **验证: 需求 12.4**

- [x] 13. SKILL.md 在线编辑器
  - [x] 13.1 实现在线编辑器页面
    - 创建 `app/publish/editor/page.tsx`：左右分栏布局
    - 左侧：代码编辑器（Monaco Editor），支持 SKILL_MD 语法高亮
    - 右侧：实时渲染预览
    - 底部工具栏：模板选择下拉、验证按钮、保存按钮、发布按钮
    - 实时验证提示（内联错误标记）
    - 提供多个 SKILL_MD 模板供快速开始
    - _需求: 7.1, 7.2, 7.3, 7.4_

- [x] 14. 检查点 - 发布流程验证
  - 确保 Skill 发布、版本管理、安全扫描、在线编辑器完整流程可用。如有问题请向用户确认。

- [ ] 15. Skill Stacks 场景打包
  - [x] 15.1 实现 Skill Stacks 页面
    - 创建 `app/stacks/page.tsx`：展示所有 Skill Stack 列表（名称、描述、包含 Skill 数量）
    - 创建 `app/stacks/[id]/page.tsx`：Stack 详情页，展示包含的所有 Skill 及协作说明
    - 实现 Stack 创建/发布 Server Action（Developer 角色）
    - _需求: 9.1, 9.2, 9.4_

  - [x] 15.2 属性测试：Skill Stack 数据完整性
    - **Property 19: Skill Stack 数据完整性**
    - **验证: 需求 9.1, 9.2**

- [x] 16. AI 智能推荐
  - [x] 16.1 实现 AI 推荐后端
    - 创建 `lib/ai.ts`：封装 AI 推荐逻辑
    - 实现 `recommendSkills(description: string)`：调用 OpenAI API 分析需求 → 语义搜索匹配 Skills → 生成推荐理由和协作关系说明
    - 创建 `app/api/ai/recommend/route.ts`：POST 接口，返回 `RecommendResponse`
    - 实现"一键添加到安装列表"功能
    - _需求: 4.1, 4.2, 4.3_

  - [x] 16.2 属性测试：AI 推荐结果结构完整性
    - **Property 8: AI 推荐结果结构完整性**
    - **验证: 需求 4.1, 4.2**

- [x] 17. 订阅推送
  - [x] 17.1 实现订阅管理
    - 创建 `app/api/subscriptions/route.ts`：订阅/退订 CRUD API
    - 创建 `app/dashboard/subscriptions/page.tsx`：订阅管理页面，展示已订阅的 Skill 和分类
    - 实现订阅 Server Actions：订阅 Skill/分类、退订、管理偏好
    - 集成 Resend 发送邮件通知（新版本发布、每周精选推荐）
    - _需求: 10.1, 10.2, 10.3, 10.4_

  - [x] 17.2 属性测试：订阅 subscribe/unsubscribe round-trip
    - **Property 21: 订阅 subscribe/unsubscribe round-trip**
    - **验证: 需求 10.1, 10.4**

  - [x] 17.3 属性测试：订阅通知触发
    - **Property 22: 订阅通知触发**
    - **验证: 需求 10.2**

- [x] 18. 检查点 - 核心功能完整性验证
  - 确保 Stacks、AI 推荐、订阅推送功能正常工作。如有问题请向用户确认。

- [ ] 19. CLI 一键安装工具
  - [x] 19.1 实现 CLI 工具核心
    - 创建 `cli/` 目录结构，配置为独立 npm 包
    - 实现 `cli/commands/install.ts`：下载并安装指定 Skill
    - 实现 `cli/commands/update.ts`：更新 Skill 到最新版本
    - 实现 `cli/commands/uninstall.ts`：卸载 Skill 及配置
    - 实现 `cli/commands/list.ts`：列出本地已安装 Skill
    - 实现网络错误处理和重试机制
    - 创建 `app/api/cli/` 对应的后端 API（install、list、auth）
    - _需求: 8.1, 8.2, 8.3, 8.4, 8.5_

  - [x] 19.2 实现 CLI Stack 批量安装
    - 实现 `cli/commands/install-stack.ts`：批量安装 Stack 中所有 Skill
    - _需求: 9.3_

  - [x] 19.3 属性测试：CLI install/uninstall round-trip
    - **Property 16: CLI install/uninstall round-trip**
    - **验证: 需求 8.1, 8.3**

  - [x] 19.4 属性测试：CLI 更新版本正确性
    - **Property 17: CLI 更新版本正确性**
    - **验证: 需求 8.2**

  - [x] 19.5 属性测试：CLI 列表一致性
    - **Property 18: CLI 列表一致性**
    - **验证: 需求 8.4**

  - [x] 19.6 属性测试：Stack 批量安装完整性
    - **Property 20: Stack 批量安装完整性**
    - **验证: 需求 9.3**

- [x] 20. Pro 会员制度
  - [x] 20.1 实现 Pro 会员功能
    - 创建 `app/pro/page.tsx`：功能对比和定价展示页
    - 集成 Stripe：创建 `app/api/webhooks/stripe/route.ts` 处理支付回调
    - 实现订阅支付流程 Server Action
    - 实现 Pro 权限中间件：检查 ProMembership 状态
    - Pro 专属功能：AI 自动评测报告接口
    - _需求: 13.1, 13.2, 13.3, 13.4_

  - [x] 20.2 属性测试：Pro 会员权限控制
    - **Property 27: Pro 会员权限控制**
    - **验证: 需求 13.4**

- [x] 21. 企业版功能
  - [x] 21.1 实现企业版核心功能
    - 创建 `app/enterprise/page.tsx`：企业版介绍页
    - 实现私有 Skill 库：基于 Team 模型的访问控制
    - 实现团队成员管理：邀请（Resend 发送邀请邮件）、角色分配（ADMIN/DEVELOPER/MEMBER）
    - 实现团队 Skill 使用统计 Server Action
    - _需求: 14.1, 14.2, 14.3, 14.4_

  - [x] 21.2 属性测试：企业私有 Skill 库访问控制
    - **Property 28: 企业私有 Skill 库访问控制**
    - **验证: 需求 14.1**

  - [x] 21.3 属性测试：团队角色权限正确性
    - **Property 29: 团队角色权限正确性**
    - **验证: 需求 14.2**

- [x] 22. 最终检查点 - 全功能验证
  - 确保所有功能模块正常工作，页面响应式布局在桌面端和移动端均正常。如有问题请向用户确认。

## Notes

- 标记 `*` 的任务为可选测试任务，可跳过以加速 MVP 交付
- 每个任务引用了具体需求编号，确保可追溯性
- 检查点任务用于阶段性验证，确保增量构建的稳定性
- 属性测试使用 fast-check 库，验证设计文档中定义的正确性属性
- 本地开发使用 MinIO 模拟华为云 OBS，通过环境变量切换
