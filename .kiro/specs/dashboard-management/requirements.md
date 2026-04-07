# 需求文档

## 简介

重构 SkillsHub 登录后的管理面板（Dashboard），采用左侧菜单 + 右侧内容区的通用管理系统布局。整合现有分散的管理功能（收藏、订阅、爬取管理、Skill 发布管理），并新增 Skill zip 包上传、版本升级、停止发布等生命周期管理能力。

## 术语表

- **Dashboard**: 登录后的用户管理面板，包含左侧导航菜单和右侧内容展示区域
- **Sidebar**: Dashboard 左侧固定导航菜单，提供各功能模块的入口
- **Skill**: AI Agent 技能包，包含 SKILL.md 描述文件和可选的 zip 资源包
- **Skill_Lifecycle**: Skill 从创建、发布、升级到停止发布的完整生命周期
- **Zip_Package**: Skill 的打包资源文件，以 .zip 格式上传
- **Content_Area**: Dashboard 右侧的主要操作和列表展示区域
- **Admin_Section**: 仅 ADMIN 角色可见的管理功能区域（如爬取管理）
- **Developer_Section**: DEVELOPER 和 ADMIN 角色可见的开发者功能区域（如 Skill 发布管理）
- **Profile_Page**: 用户个人信息管理页面，包含基本信息编辑和密码修改两个独立区域
- **Basic_Info_Section**: Profile_Page 中的基本信息区域，包含用户名和邮箱的编辑与保存
- **Password_Section**: Profile_Page 中的密码修改区域，拥有独立的保存按钮

## 需求

### 需求 1：Dashboard 布局重构

**用户故事：** 作为登录用户，我希望管理面板采用左侧菜单 + 右侧内容区的布局，以便高效地在各功能模块间切换。

#### 验收标准

1. THE Dashboard SHALL 采用左侧固定 Sidebar 和右侧 Content_Area 的双栏布局
2. THE Sidebar SHALL 展示当前用户的基本信息（头像、名称、角色）
3. THE Sidebar SHALL 包含以下导航菜单项：概览、收藏管理、订阅管理、Skill 管理（Developer/Admin 可见）、爬取管理（Admin 可见）、用户设置（所有角色可见）
4. WHEN 用户点击 Sidebar 中的菜单项时，THE Content_Area SHALL 展示对应功能模块的内容
5. THE Sidebar SHALL 高亮显示当前激活的菜单项
6. WHILE 屏幕宽度小于 768px 时，THE Sidebar SHALL 折叠为可展开的抽屉式菜单
7. THE Dashboard SHALL 根据用户角色（USER / DEVELOPER / ADMIN）动态显示对应的菜单项

### 需求 2：Skill 管理模块整合

**用户故事：** 作为开发者，我希望在 Dashboard 内统一管理我发布的所有 Skill，以便集中查看状态、编辑和管理版本。

#### 验收标准

1. THE Skill_Management_Module SHALL 在 Dashboard 的 Content_Area 中展示当前用户发布的所有 Skill 列表
2. THE Skill 列表 SHALL 展示每个 Skill 的名称、版本号、发布状态、下载量和评分
3. WHEN 用户点击 Skill 列表中的某个 Skill 时，THE Content_Area SHALL 展示该 Skill 的详细管理页面
4. THE Skill 列表 SHALL 支持按发布状态（已发布 / 草稿 / 已停止）筛选
5. IF 用户角色不是 DEVELOPER 或 ADMIN，THEN THE Dashboard SHALL 隐藏 Skill 管理菜单项

### 需求 3：Skill Zip 包上传

**用户故事：** 作为开发者，我希望能上传 Skill 的 zip 资源包，以便分发包含完整文件结构的 Skill。

#### 验收标准

1. THE Upload_Module SHALL 提供 zip 文件拖拽上传和点击选择上传两种方式
2. WHEN 用户选择 zip 文件后，THE Upload_Module SHALL 验证文件格式为 .zip 且文件大小不超过 50MB
3. IF 上传的文件不是 .zip 格式或超过大小限制，THEN THE Upload_Module SHALL 显示具体的错误提示信息
4. WHEN zip 文件上传成功后，THE Upload_Module SHALL 将文件 URL 关联到对应的 SkillVersion 记录
5. THE Upload_Module SHALL 在上传过程中显示上传进度百分比
6. IF 上传过程中发生网络错误，THEN THE Upload_Module SHALL 显示错误信息并允许用户重试

### 需求 4：Skill 版本升级管理

**用户故事：** 作为开发者，我希望在 Dashboard 中管理 Skill 的版本升级，以便方便地提交新版本和查看版本历史。

#### 验收标准

1. THE Version_Management SHALL 在 Skill 详情管理页面中展示完整的版本历史列表
2. THE 版本历史列表 SHALL 按创建时间倒序排列，并标识当前活跃版本
3. WHEN 用户提交新版本时，THE Version_Management SHALL 验证新版本号大于当前活跃版本号
4. WHEN 用户提交新版本并附带 zip 包时，THE Version_Management SHALL 同时关联 SKILL.md 内容和 zip 包 URL
5. WHEN 新版本提交成功后，THE Version_Management SHALL 自动触发安全扫描
6. IF 安全扫描检测到高风险项，THEN THE Version_Management SHALL 阻止该版本发布并显示风险详情

### 需求 5：停止发布功能

**用户故事：** 作为开发者，我希望能停止发布某个 Skill，以便在需要时将其从市场下架。

#### 验收标准

1. THE Skill_Management_Module SHALL 为每个已发布的 Skill 提供"停止发布"操作按钮
2. WHEN 用户点击"停止发布"按钮时，THE Skill_Management_Module SHALL 显示确认对话框，说明停止发布的影响
3. WHEN 用户确认停止发布后，THE Skill_Management_Module SHALL 将 Skill 的 isPublished 字段设为 false
4. WHEN Skill 停止发布后，THE Skill_Management_Module SHALL 在列表中将该 Skill 标记为"已停止"状态
5. THE Skill_Management_Module SHALL 为已停止发布的 Skill 提供"重新发布"操作按钮
6. WHEN 用户点击"重新发布"按钮时，THE Skill_Management_Module SHALL 将 Skill 的 isPublished 字段设为 true

### 需求 6：现有功能模块迁移

**用户故事：** 作为用户，我希望现有的收藏管理、订阅管理功能无缝迁移到新的 Dashboard 布局中，以便保持功能一致性。

#### 验收标准

1. THE Dashboard SHALL 在 Content_Area 中展示收藏管理功能，保持现有的收藏列表展示和取消收藏操作
2. THE Dashboard SHALL 在 Content_Area 中展示订阅管理功能，保持现有的订阅列表展示和取消订阅操作
3. THE Dashboard 概览页 SHALL 展示用户的统计摘要（收藏数、发布数、订阅数）
4. WHEN 用户通过旧路径（如 /dashboard/favorites）访问时，THE Dashboard SHALL 正确路由到新布局中对应的功能模块

### 需求 7：管理员爬取管理整合

**用户故事：** 作为管理员，我希望爬取管理功能整合到 Dashboard 的统一布局中，以便与其他管理功能保持一致的操作体验。

#### 验收标准

1. WHILE 用户角色为 ADMIN 时，THE Sidebar SHALL 显示"爬取管理"菜单项
2. THE 爬取管理模块 SHALL 在 Content_Area 中保持现有的数据源选择、爬取任务提交和任务列表功能
3. IF 用户角色不是 ADMIN，THEN THE Dashboard SHALL 隐藏爬取管理菜单项且拒绝访问爬取管理 API


### 需求 8：用户信息管理

**用户故事：** 作为登录用户，我希望在 Dashboard 中管理我的个人信息和密码，以便随时更新账户资料。

#### 验收标准

1. THE Sidebar SHALL 为所有已登录角色（USER / DEVELOPER / ADMIN）显示"用户设置"菜单项
2. THE Profile_Page SHALL 包含 Basic_Info_Section 和 Password_Section 两个独立区域
3. THE Basic_Info_Section SHALL 展示当前用户的用户名和邮箱，并允许编辑
4. THE Basic_Info_Section SHALL 提供独立的"保存"按钮，用于提交用户名和邮箱的修改
5. WHEN 用户点击 Basic_Info_Section 的"保存"按钮时，THE Profile_Page SHALL 将修改后的用户名和邮箱持久化到数据库
6. THE Password_Section SHALL 包含当前密码、新密码、确认新密码三个输入字段
7. THE Password_Section SHALL 提供独立的"修改密码"按钮，与 Basic_Info_Section 的保存按钮分开
8. WHEN 用户点击 Password_Section 的"修改密码"按钮时，THE Profile_Page SHALL 验证当前密码正确、新密码与确认密码一致后更新密码
9. IF 当前密码验证失败，THEN THE Profile_Page SHALL 显示"当前密码不正确"的错误提示
10. IF 新密码与确认密码不一致，THEN THE Profile_Page SHALL 显示"两次输入的密码不一致"的错误提示
11. WHEN 用户名或邮箱保存成功后，THE Profile_Page SHALL 显示成功提示信息
12. WHEN 密码修改成功后，THE Profile_Page SHALL 显示成功提示信息并清空密码输入字段
13. IF 修改后的邮箱已被其他用户使用，THEN THE Profile_Page SHALL 显示"该邮箱已被注册"的错误提示
