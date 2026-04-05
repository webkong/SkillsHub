# 任务列表

## 任务 1: Prisma Schema 变更 - 新增爬取相关模型
- [x] 在 prisma/schema.prisma 中新增 ScrapeSource、ScrapeJobStatus 枚举
- [x] 新增 ScrapeJob 模型
- [x] 新增 RawSkillData 模型
- [x] 新增 ScrapedSkill 模型（需在 Category 模型中添加反向关系）
- [x] 执行 prisma generate 验证 schema 正确性

## 任务 2: 爬取类型定义与基础模块
- [x] 创建 lib/scraper/types.ts - 定义 RawSkillItem、ScrapeAdapter、NormalizedSkill 等接口
- [x] 创建 lib/scraper/rate-limiter.ts - Redis 速率限制器
- [x] 创建 lib/scraper/queue.ts - Redis 任务队列

## 任务 3: 数据处理管道
- [x] 创建 lib/scraper/normalizer.ts - 数据标准化（slug 生成、HTML 清洗、评分转换）
- [x] 创建 lib/scraper/category-mapper.ts - 分类映射
- [x] 创建 lib/scraper/deduplicator.ts - 去重逻辑

## 任务 4: 爬取引擎与适配器
- [x] 安装 playwright 依赖
- [x] 创建 lib/scraper/adapters/skillsmp.ts - SkillsMP 适配器
- [x] 创建 lib/scraper/adapters/clawhub.ts - ClawHub 适配器
- [x] 创建 lib/scraper/adapters/tencent.ts - Tencent SkillHub 适配器
- [x] 创建 lib/scraper/adapters/skillhub-club.ts - SkillHub.club 适配器
- [x] 创建 lib/scraper/engine.ts - 爬取引擎（调度适配器 + 数据管道）

## 任务 5: API 路由
- [x] 创建 app/api/admin/scrape/jobs/route.ts - POST 创建任务 + GET 任务列表
- [x] 创建 app/api/admin/scrape/jobs/[id]/route.ts - GET 任务详情
- [x] 创建 app/api/admin/scrape/jobs/[id]/results/route.ts - GET 爬取结果

## 任务 6: 统一 Skill 查询
- [x] 创建 lib/actions/unified-skill.ts - 合并 Skill 表和 ScrapedSkill 表的查询逻辑

## 任务 7: 爬取管理界面
- [x] 创建 app/dashboard/scrape/page.tsx - 管理页面（权限校验）
- [x] 创建 app/dashboard/scrape/scrape-client.tsx - 客户端交互组件
- [x] 在 dashboard 页面中为 ADMIN 用户添加爬取管理入口链接
