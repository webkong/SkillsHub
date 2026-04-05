# 需求文档

## 简介

为 SkillsHub 平台添加 Skill 爬取能力，从外部站点（skillsmp.com、clawhub.ai、skillhub.tencent.com、skillhub.club）自动抓取 Skill 元数据信息（包括名称、描述、标签、评分、分类、版本、GitHub 仓库地址等），经过清洗和去重后导入本地数据库，丰富平台 Skill 生态。真正的 Skill 文件内容通过元数据中的 GitHub 地址从 GitHub 仓库获取。

## 术语表

- **Scraper**: Skill 爬取引擎，负责从外部站点抓取 Skill 元数据
- **Scrape_Source**: 爬取数据来源站点，包含 skillsmp.com、clawhub.ai、skillhub.tencent.com、skillhub.club 四个目标站点
- **Scrape_Job**: 一次爬取任务的执行实例，包含任务状态、进度和结果统计
- **Scrape_Adapter**: 针对特定 Scrape_Source 的爬取适配器，封装该站点的页面解析和元数据提取逻辑
- **Raw_Skill_Data**: 从外部站点抓取的未经处理的原始 Skill 元数据
- **Data_Normalizer**: 数据标准化模块，将不同来源的 Raw_Skill_Data 转换为统一的 Skill 数据格式
- **Deduplicator**: 去重模块，基于名称相似度和内容匹配识别重复 Skill
- **Category_Mapper**: 分类映射模块，将外部站点的分类体系映射到 SkillsHub 本地分类树
- **Scrape_Queue**: 基于 Redis 的爬取任务队列，管理爬取任务的调度和并发控制
- **Rate_Limiter**: 请求速率限制器，控制对目标站点的请求频率以避免被封禁
- **Admin**: 拥有 ADMIN 角色的用户，通过 NextAuth 登录 SkillsHub 后可以访问爬取管理功能；非 ADMIN 角色用户无法看到或访问爬取管理相关页面
- **Scrape_Management_Page**: SkillsHub 后台中仅 ADMIN 角色用户可见的爬取管理页面，提供触发爬取、查看任务状态、查看爬取结果等功能
- **GitHub_Repository_URL**: Skill 的 GitHub 仓库地址，作为获取真正 Skill 文件内容的来源；爬取站点提供的是元数据，实际 Skill 文件从该 GitHub 地址获取

## 需求

### 需求 1：多站点爬取适配

**用户故事：** 作为一名 Admin，我想从多个外部站点爬取 Skill 元数据信息，以便丰富 SkillsHub 平台的 Skill 数据。

#### 验收标准

1. THE Scraper SHALL 支持以下四个 Scrape_Source 的元数据爬取：skillsmp.com、clawhub.ai、skillhub.tencent.com、skillhub.club
2. WHEN Admin 选择一个 Scrape_Source 并触发爬取时，THE Scraper SHALL 使用对应的 Scrape_Adapter 执行元数据抓取
3. THE Scrape_Adapter 针对 skillsmp.com SHALL 提取 Skill 名称、描述、作者（GitHub 用户名）、stars 数、分类、更新日期、收藏数、GitHub 仓库地址
4. THE Scrape_Adapter 针对 clawhub.ai SHALL 提取 Skill 名称、版本号、描述、作者、highlighted 标记、GitHub 仓库地址
5. THE Scrape_Adapter 针对 skillhub.tencent.com SHALL 提取 Skill 名称、描述、分类、下载量、stars 数、版本号、GitHub 仓库地址
6. THE Scrape_Adapter 针对 skillhub.club SHALL 提取 Skill 名称、描述、GitHub 仓库地址

7. WHEN Scrape_Source 使用 JavaScript 渲染页面（skillsmp.com、skillhub.tencent.com）时，THE Scrape_Adapter SHALL 使用无头浏览器模式获取渲染后的页面内容
8. WHEN Scrape_Source 使用滚动加载（clawhub.ai）时，THE Scrape_Adapter SHALL 模拟滚动行为以加载全部数据

### 需求 2：数据标准化与映射

**用户故事：** 作为一名 Admin，我想将不同来源的 Skill 元数据统一为标准格式，以便导入后数据一致且可用。

#### 验收标准

1. WHEN Raw_Skill_Data 从任意 Scrape_Source 获取后，THE Data_Normalizer SHALL 将元数据转换为与 SkillsHub Skill 模型一致的标准格式，标准格式中包含 GitHub_Repository_URL 字段
2. THE Data_Normalizer SHALL 将 Raw_Skill_Data 中的名称字段标准化为合法的 slug 格式（小写字母、数字和连字符）
3. WHEN Raw_Skill_Data 包含分类信息时，THE Category_Mapper SHALL 将外部分类映射到 SkillsHub 本地 Category 树中最匹配的分类
4. IF Raw_Skill_Data 的分类无法映射到现有 Category，THEN THE Category_Mapper SHALL 将该 Skill 归入"未分类"默认分类
5. WHEN Raw_Skill_Data 包含评分或 stars 数据时，THE Data_Normalizer SHALL 将其转换为 SkillsHub 的 0-5 分评分体系
6. THE Data_Normalizer SHALL 对 Raw_Skill_Data 中的 HTML 标签和特殊字符进行清洗，保留纯文本内容
7. IF Raw_Skill_Data 缺少 GitHub_Repository_URL 字段，THEN THE Data_Normalizer SHALL 将该条数据标记为不完整并记录警告日志

### 需求 3：去重与合并

**用户故事：** 作为一名 Admin，我想在导入爬取数据时自动识别和处理重复 Skill，以避免平台出现大量重复内容。

#### 验收标准

1. WHEN 标准化后的 Skill 数据准备导入时，THE Deduplicator SHALL 基于 Skill 名称精确匹配检查是否已存在相同 Skill
2. WHEN Deduplicator 检测到名称完全匹配的已有 Skill 时，THE Deduplicator SHALL 跳过该条数据并记录跳过原因
3. WHEN 同一 Skill 从多个 Scrape_Source 获取到数据时，THE Deduplicator SHALL 优先保留信息最完整的版本（字段填充率最高）
4. THE Deduplicator SHALL 在每次爬取任务完成后输出去重统计：总抓取数、新增数、跳过数、合并数

### 需求 4：爬取任务管理

**用户故事：** 作为一名 Admin，我想管理爬取任务的执行和调度，以便控制爬取频率和监控爬取状态。

#### 验收标准

1. WHEN Admin 在 Scrape_Management_Page 中触发爬取任务时，THE Scrape_Queue SHALL 创建一个 Scrape_Job 并加入任务队列
2. THE Scrape_Job SHALL 记录以下状态信息：任务状态（pending/running/completed/failed）、开始时间、结束时间、已处理数量、总数量、错误信息
3. WHILE Scrape_Job 正在执行时，THE Scraper SHALL 通过 Redis 实时更新任务进度
4. THE Scrape_Queue SHALL 限制同一时间最多运行 1 个 Scrape_Job，后续任务排队等待
5. WHEN Admin 查询爬取任务列表时，THE Scrape_Queue SHALL 返回所有 Scrape_Job 的状态和统计信息
6. IF Scrape_Job 执行过程中发生不可恢复的错误，THEN THE Scrape_Job SHALL 将状态标记为 failed 并记录错误详情

### 需求 5：请求速率控制与容错

**用户故事：** 作为一名 Admin，我想确保爬取过程不会因请求过快而被目标站点封禁，并且能够从错误中恢复。

#### 验收标准

1. THE Rate_Limiter SHALL 对每个 Scrape_Source 独立限制请求频率，默认间隔不低于 2 秒
2. WHEN 目标站点返回 HTTP 429（Too Many Requests）状态码时，THE Scraper SHALL 暂停该 Scrape_Source 的请求并等待指数退避时间后重试
3. IF 单个页面请求连续失败 3 次，THEN THE Scraper SHALL 跳过该页面并记录失败 URL 和错误原因
4. WHEN 目标站点返回 HTTP 403（Forbidden）状态码时，THE Scraper SHALL 记录该 URL 并标记为需要人工检查
5. THE Scraper SHALL 在每次请求中设置合理的 User-Agent 头信息
6. IF 爬取任务因进程中断而未完成，THEN THE Scraper SHALL 支持从上次中断位置继续执行（断点续爬）

### 需求 6：爬取数据存储

**用户故事：** 作为一名 Admin，我想将爬取的原始元数据和处理后的数据分别存储，与用户发布的 Skill 数据完全隔离，以便追溯数据来源、排查问题，并确保爬取系统不影响现有服务。

#### 验收标准

1. THE Scraper SHALL 将 Raw_Skill_Data 存储到独立的数据表中，包含来源站点、原始 URL、GitHub_Repository_URL、抓取时间和原始 JSON 数据
2. WHEN 标准化和去重完成后，THE Scraper SHALL 将最终数据写入独立的 ScrapedSkill 表，而非现有的 Skill 表，以确保爬取系统与用户发布的 Skill 数据完全解耦
3. THE Scraper SHALL 为每条 ScrapedSkill 记录标记数据来源（source 字段），值为对应的 Scrape_Source 标识
4. THE Scraper SHALL 为爬取导入的 ScrapedSkill 设置 isPublished 为 true，使其在平台上可见
5. THE SkillsHub SHALL 不对现有 Skill 表做任何结构变更，爬取功能的增删改不影响 Skill 表及其关联服务
6. WHEN 前端页面需要展示所有 Skill 数据时，THE SkillsHub SHALL 通过应用层查询合并 Skill 表和 ScrapedSkill 表的数据，冷启动阶段仅查询 ScrapedSkill 表
7. WHEN Skill 表和 ScrapedSkill 表中存在同名记录时，THE SkillsHub SHALL 优先展示用户发布的 Skill 版本，隐藏 ScrapedSkill 中的对应记录

### 需求 7：爬取管理界面

**用户故事：** 作为一名 Admin，我想在 SkillsHub 后台中拥有一个专属的爬取管理页面，以便触发爬取任务、查看任务状态和爬取结果。

#### 验收标准

1. WHEN 拥有 ADMIN 角色的用户登录 SkillsHub 后，THE Scrape_Management_Page SHALL 在 dashboard 导航中显示爬取管理入口
2. WHEN 非 ADMIN 角色用户登录 SkillsHub 后，THE Scrape_Management_Page SHALL 对该用户不可见，dashboard 导航中不显示爬取管理入口
3. IF 非 ADMIN 角色用户尝试直接访问 Scrape_Management_Page 的 URL，THEN THE SkillsHub SHALL 返回 403 禁止访问并重定向到 dashboard 首页
4. THE Scrape_Management_Page SHALL 提供 Scrape_Source 选择功能，Admin 可以选择一个或多个目标站点发起爬取
5. WHEN Admin 在 Scrape_Management_Page 中点击触发爬取按钮时，THE Scrape_Management_Page SHALL 向 Scrape_Queue 提交爬取任务并显示任务创建成功提示
6. THE Scrape_Management_Page SHALL 展示 Scrape_Job 列表，包含每个任务的状态、来源站点、开始时间、已处理数量、总数量和错误信息
7. WHILE Scrape_Job 正在执行时，THE Scrape_Management_Page SHALL 实时更新该任务的进度信息
8. THE Scrape_Management_Page SHALL 提供爬取结果查看功能，展示每次爬取任务导入的 Skill 列表及其来源和状态（新增、跳过、合并）
