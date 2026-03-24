# 需求文档

## 简介

SkillsHub 是一个基于 Next.js 全栈方案构建的 AI Agent Skills 市场网站。平台聚合来自多种 AI Agent（Claude、Codex、Gemini 等）的 Skills，提供语义搜索、分类浏览、一键安装、Skill 发布与版本管理、Skill Stacks 场景打包等核心能力。目标是成为开发者和用户发现、安装、管理 AI Agent Skills 的一站式平台。

## 术语表

- **SkillsHub**: 本项目的 AI Agent Skills 市场网站
- **Skill**: 一个可安装的 AI Agent 能力包，包含描述、配置和使用说明
- **Skill_Card**: 在列表页展示单个 Skill 摘要信息的 UI 组件
- **Skill_Detail_Page**: 展示单个 Skill 完整信息的页面
- **Skill_Stack**: 多个 Skill 的预配置组合包，面向特定使用场景
- **SKILL_MD**: 基于 SKILL.md 开放标准的 Skill 描述文件格式
- **Search_Engine**: 平台的语义搜索引擎，支持自然语言查询
- **Category_Browser**: 按场景、职业、技术等维度浏览 Skill 的功能模块
- **Ranking_System**: 基于下载量、评分、更新时间等指标的排行榜系统
- **AI_Recommender**: 根据用户自然语言描述推荐 Skill 组合的智能推荐模块
- **CLI_Tool**: 命令行安装工具，支持一键安装、更新、卸载 Skill
- **Publisher_Portal**: 开发者发布和管理 Skill 的后台模块
- **Security_Scanner**: 对 Skill 进行安全扫描并生成报告的模块
- **Subscription_Service**: 邮件和站内通知推送服务
- **Pro_Membership**: 付费会员制度，提供增值功能
- **Enterprise_Edition**: 企业版，提供私有 Skill 库和团队管理功能
- **Visitor**: 未登录的匿名访问用户
- **User**: 已注册并登录的普通用户
- **Developer**: 在平台发布 Skill 的开发者用户

## 需求

### 需求 1：语义搜索

**用户故事：** 作为一名 User，我想通过自然语言描述我的需求来搜索 Skill，以便快速找到最匹配的 Skill。

#### 验收标准

1. WHEN User 在搜索框中输入自然语言查询并提交，THE Search_Engine SHALL 返回按相关度排序的 Skill 列表
2. WHEN 搜索结果返回时，THE Search_Engine SHALL 在每个结果中展示 Skill 名称、描述摘要、下载量和评分
3. IF 搜索查询未匹配到任何 Skill，THEN THE Search_Engine SHALL 展示"未找到匹配结果"提示并推荐相关分类
4. WHEN User 输入搜索查询时，THE Search_Engine SHALL 提供实时搜索建议下拉列表

### 需求 2：分类浏览

**用户故事：** 作为一名 User，我想按场景、职业或技术分类浏览 Skill，以便系统化地发现感兴趣的 Skill。

#### 验收标准

1. THE Category_Browser SHALL 展示所有顶级分类及其包含的 Skill 数量
2. WHEN User 选择一个分类时，THE Category_Browser SHALL 展示该分类下的所有 Skill 列表
3. WHEN User 在分类页面中选择排序方式（下载量、评分、最新更新）时，THE Category_Browser SHALL 按所选方式重新排序 Skill 列表
4. THE Category_Browser SHALL 支持多级分类导航，允许 User 逐级深入浏览子分类

### 需求 3：热门榜单

**用户故事：** 作为一名 User，我想查看热门 Skill 榜单，以便发现当前最受欢迎和最优质的 Skill。

#### 验收标准

1. THE Ranking_System SHALL 提供按下载量、评分、最新发布三种维度的独立榜单
2. THE Ranking_System SHALL 在每个榜单中展示前 50 个 Skill 的排名、名称、描述摘要和对应指标数值
3. WHEN 新的下载或评分事件发生时，THE Ranking_System SHALL 在 24 小时内更新榜单数据

### 需求 4：AI 智能推荐

**用户故事：** 作为一名 User，我想输入"我想做XXX"这样的自然语言描述，让平台推荐适合的 Skill 组合，以便快速获得完整的解决方案。

#### 验收标准

1. WHEN User 输入自然语言需求描述时，THE AI_Recommender SHALL 返回一组推荐的 Skill 组合及每个 Skill 的推荐理由
2. WHEN AI_Recommender 返回推荐结果时，THE AI_Recommender SHALL 展示推荐的 Skill 之间的协作关系说明
3. THE AI_Recommender SHALL 允许 User 一键将推荐的 Skill 组合添加到安装列表

### 需求 5：Skill 详情展示

**用户故事：** 作为一名 User，我想查看 Skill 的完整详情，以便在安装前充分了解该 Skill 的功能、质量和安全性。

#### 验收标准

1. THE Skill_Detail_Page SHALL 展示 Skill 的名称、版本号、作者、描述、使用示例和安装命令
2. THE Skill_Detail_Page SHALL 展示 Skill 的下载量、平均评分、评分人数和最近更新日期
3. THE Skill_Detail_Page SHALL 展示 Security_Scanner 的安全扫描结果摘要
4. THE Skill_Detail_Page SHALL 展示 Skill 的依赖说明，包括所需运行环境和 API Key 要求
5. WHEN User 点击"安装"按钮时，THE Skill_Detail_Page SHALL 展示对应 Agent 的一键安装命令并支持复制到剪贴板
6. THE Skill_Detail_Page SHALL 展示该 Skill 支持的 AI Agent 类型列表（Claude、Codex、Gemini 等）

### 需求 6：Skill 发布与版本管理

**用户故事：** 作为一名 Developer，我想在平台上发布和管理我的 Skill，以便让更多用户发现和使用我的 Skill。

#### 验收标准

1. WHEN Developer 提交 Skill 发布表单时，THE Publisher_Portal SHALL 验证 SKILL_MD 格式的合规性并创建新的 Skill 记录
2. WHEN Developer 提交新版本时，THE Publisher_Portal SHALL 创建新版本记录并保留所有历史版本
3. THE Publisher_Portal SHALL 允许 Developer 回滚到任意历史版本
4. WHEN Developer 发布新版本时，THE Security_Scanner SHALL 自动对新版本执行安全扫描并生成报告
5. IF SKILL_MD 格式验证失败，THEN THE Publisher_Portal SHALL 返回具体的格式错误信息和修正建议

### 需求 7：SKILL.md 在线编辑器

**用户故事：** 作为一名 Developer，我想使用在线编辑器编写和预览 SKILL.md 文件，以便更高效地创建符合标准的 Skill 描述。

#### 验收标准

1. THE Publisher_Portal SHALL 提供支持语法高亮的 SKILL_MD 在线编辑器
2. WHEN Developer 编辑 SKILL_MD 内容时，THE Publisher_Portal SHALL 实时展示渲染后的预览效果
3. WHEN Developer 保存 SKILL_MD 时，THE Publisher_Portal SHALL 验证内容是否符合 SKILL_MD 开放标准并提示不合规项
4. THE Publisher_Portal SHALL 提供 SKILL_MD 模板供 Developer 快速开始编写

### 需求 8：CLI 一键安装工具

**用户故事：** 作为一名 User，我想通过命令行工具一键安装、更新和卸载 Skill，以便在本地高效管理 Skill。

#### 验收标准

1. WHEN User 执行安装命令时，THE CLI_Tool SHALL 下载并安装指定 Skill 到本地环境
2. WHEN User 执行更新命令时，THE CLI_Tool SHALL 将指定 Skill 更新到最新版本
3. WHEN User 执行卸载命令时，THE CLI_Tool SHALL 移除指定 Skill 及其相关配置
4. WHEN User 执行列表命令时，THE CLI_Tool SHALL 展示本地已安装的所有 Skill 及其版本信息
5. IF 安装过程中发生网络错误，THEN THE CLI_Tool SHALL 展示具体错误信息并提供重试选项

### 需求 9：Skill Stacks 场景打包

**用户故事：** 作为一名 User，我想浏览和安装预配置的 Skill 组合包，以便针对特定场景（如"帮我做PPT"）一次性获取所有需要的 Skill。

#### 验收标准

1. THE SkillsHub SHALL 在首页和独立页面展示可用的 Skill_Stack 列表，包含名称、描述和包含的 Skill 数量
2. WHEN User 查看 Skill_Stack 详情时，THE SkillsHub SHALL 展示该 Stack 包含的所有 Skill 及其协作说明
3. WHEN User 选择安装 Skill_Stack 时，THE CLI_Tool SHALL 批量安装该 Stack 中的所有 Skill
4. THE Publisher_Portal SHALL 允许 Developer 创建和发布自定义 Skill_Stack

### 需求 10：订阅推送

**用户故事：** 作为一名 User，我想订阅感兴趣的分类或 Skill 更新通知，以便及时了解新发布和重要更新。

#### 验收标准

1. THE Subscription_Service SHALL 允许 User 订阅指定分类或指定 Skill 的更新通知
2. WHEN 订阅的分类中有新 Skill 发布或订阅的 Skill 有新版本时，THE Subscription_Service SHALL 通过邮件通知 User
3. THE Subscription_Service SHALL 提供每周精选 Skill 推荐邮件
4. THE Subscription_Service SHALL 允许 User 管理订阅偏好和退订

### 需求 11：用户认证与个人中心

**用户故事：** 作为一名 Visitor，我想注册和登录平台，以便使用收藏、评分、发布等需要身份认证的功能。

#### 验收标准

1. THE SkillsHub SHALL 支持邮箱注册和登录
2. THE SkillsHub SHALL 支持 GitHub OAuth 第三方登录
3. WHEN User 登录后，THE SkillsHub SHALL 展示个人中心页面，包含收藏的 Skill、已安装记录和发布的 Skill
4. THE SkillsHub SHALL 允许 User 收藏 Skill 并在个人中心查看收藏列表
5. WHEN User 在 Skill_Detail_Page 提交评分时，THE SkillsHub SHALL 记录评分并更新该 Skill 的平均评分

### 需求 12：安全扫描

**用户故事：** 作为一名 User，我想查看 Skill 的安全扫描结果，以便评估安装该 Skill 的安全风险。

#### 验收标准

1. WHEN Developer 发布新 Skill 或新版本时，THE Security_Scanner SHALL 自动执行安全扫描
2. THE Security_Scanner SHALL 生成包含风险等级（低/中/高）和具体风险项的扫描报告
3. THE Skill_Detail_Page SHALL 展示安全扫描通过/未通过的标识
4. IF Security_Scanner 检测到高风险项，THEN THE Publisher_Portal SHALL 阻止该版本发布并通知 Developer 修复

### 需求 13：Pro 会员制度

**用户故事：** 作为一名 User，我想订阅 Pro 会员，以便获得高级功能如 AI 自动评测报告、优先推荐等增值服务。

#### 验收标准

1. THE SkillsHub SHALL 展示 Pro_Membership 的功能对比和定价信息
2. WHEN User 选择订阅 Pro_Membership 时，THE SkillsHub SHALL 引导 User 完成支付流程
3. WHILE User 拥有有效的 Pro_Membership，THE AI_Recommender SHALL 提供更精准的个性化推荐
4. WHILE User 拥有有效的 Pro_Membership，THE SkillsHub SHALL 提供 Skill 的 AI 自动评测报告

### 需求 14：企业版功能

**用户故事：** 作为一名企业管理员，我想使用企业版功能管理私有 Skill 库和团队权限，以便在团队内部安全地共享和管理 Skill。

#### 验收标准

1. THE Enterprise_Edition SHALL 提供独立的私有 Skill 库，仅团队成员可访问
2. THE Enterprise_Edition SHALL 支持团队成员角色管理（管理员、开发者、普通成员）
3. WHEN 企业管理员邀请新成员时，THE Enterprise_Edition SHALL 通过邮件发送邀请链接
4. THE Enterprise_Edition SHALL 提供团队级别的 Skill 使用统计和分析报表

### 需求 15：首页与整体布局

**用户故事：** 作为一名 Visitor，我想在首页快速了解平台功能并发现热门 Skill，以便高效开始使用平台。

#### 验收标准

1. THE SkillsHub SHALL 在首页展示搜索框、热门分类入口、精选 Skill 列表和 Skill_Stack 推荐
2. THE SkillsHub SHALL 提供响应式布局，在桌面端和移动端均可正常浏览和操作
3. THE SkillsHub SHALL 在页面顶部提供全局导航栏，包含搜索、分类、榜单、登录入口
4. WHEN 页面加载时间超过 3 秒时，THE SkillsHub SHALL 展示加载骨架屏以提升用户感知体验
