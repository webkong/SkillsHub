# 实施计划：Dashboard 管理面板重构

## 概述

将现有 Dashboard 重构为 Sidebar + Content Area 统一布局，整合收藏、订阅、Skill 发布管理、爬取管理等功能模块，新增 Skill zip 包上传、停止发布/重新发布、用户信息管理等能力。按依赖关系排序，先搭建布局骨架，再逐步迁移和新建功能模块。

## 任务

- [x] 1. 搭建 Dashboard Layout 和 Sidebar 组件（新建）
  - [x] 1.1 创建 `app/dashboard/layout.tsx` — Dashboard 嵌套 Layout
    - Server Component，校验登录状态（未登录重定向 `/auth/login`）
    - 查询当前用户信息（name, email, image, role）
    - 渲染 Sidebar + Content Area 双栏布局（左侧固定 Sidebar，右侧 `{children}`）
    - 将用户信息传递给 Sidebar 组件
    - _需求: 1.1, 1.7_
  - [x] 1.2 创建 `components/dashboard/sidebar.tsx` — Sidebar 导航组件
    - Client Component，接收 `SidebarProps`（user 信息）
    - 展示用户头像、名称、角色
    - 渲染导航菜单项：概览、收藏管理、订阅管理、Skill 管理（DEVELOPER/ADMIN）、爬取管理（ADMIN）、用户设置（所有角色）
    - 使用 `usePathname()` 高亮当前激活菜单项
    - 响应式：桌面端固定侧边栏，移动端（<768px）折叠为抽屉式菜单
    - _需求: 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 2.5, 7.1, 7.3, 8.1_
  - [x]* 1.3 编写属性测试：角色决定菜单可见性
    - **Property 1: 角色决定菜单可见性**
    - 生成随机 UserRole（USER / DEVELOPER / ADMIN），验证 Sidebar 渲染的菜单项集合严格匹配角色权限规则
    - **验证: 需求 1.3, 1.7, 2.5, 7.1, 7.3, 8.1**
  - [x]* 1.4 编写属性测试：路径决定高亮菜单项
    - **Property 2: 路径决定高亮菜单项**
    - 生成随机有效 Dashboard 子路径，验证有且仅有一个菜单项被标记为激活状态
    - **验证: 需求 1.5**

- [x] 2. 重构概览页（增强复用）
  - [x] 2.1 重构 `app/dashboard/page.tsx` — 概览页
    - 移除外层 `max-w-4xl` 容器（由 Dashboard Layout 控制）
    - 新增订阅数统计（并行查询 favoriteCount, publishedCount, subscriptionCount）
    - 统计卡片链接到对应管理页面
    - 移除原有的 ADMIN 管理入口区域（已由 Sidebar 承担）
    - _需求: 6.3_
  - [x]* 2.2 编写属性测试：概览统计一致性
    - **Property 10: 概览统计一致性**
    - 生成随机用户数据集，验证概览页统计数字等于实际记录数
    - **验证: 需求 6.3**

- [x] 3. 迁移收藏管理和订阅管理（迁移）
  - [x] 3.1 调整 `app/dashboard/favorites/page.tsx` — 收藏管理页
    - 移除外层 `max-w-4xl` 容器，适配 Dashboard Layout
    - 保持现有收藏列表展示和取消收藏操作不变
    - _需求: 6.1, 6.4_
  - [x] 3.2 调整 `app/dashboard/subscriptions/page.tsx` — 订阅管理页
    - 移除外层 `max-w-4xl` 容器，适配 Dashboard Layout
    - 保持现有订阅列表展示和取消订阅操作不变
    - _需求: 6.2, 6.4_

- [x] 4. Checkpoint — 确保布局和基础迁移正常
  - 确保所有测试通过，如有问题请向用户确认。

- [x] 5. 实现 Skill 管理模块 — 列表页（增强复用）
  - [x] 5.1 创建 `app/dashboard/skills/page.tsx` — Skill 列表页
    - 从 `app/publish/page.tsx` 迁移，移除外层容器
    - 新增状态筛选 Tab（全部 / 已发布 / 草稿 / 已停止）
    - 每行增加"停止发布"/"重新发布"操作按钮（根据 isPublished 状态互斥显示）
    - 链接路径从 `/publish/...` 改为 `/dashboard/skills/...`
    - _需求: 2.1, 2.2, 2.4, 5.1, 5.4, 5.5_
  - [x] 5.2 在 `lib/actions/publish.ts` 中新增 `toggleSkillPublish` Server Action
    - 校验登录状态和角色权限（DEVELOPER/ADMIN）
    - 校验 Skill 归属（authorId === userId）
    - 切换 `isPublished` 字段
    - revalidatePath 相关路径
    - _需求: 5.3, 5.6_
  - [x]* 5.3 编写属性测试：Skill 列表归属正确性
    - **Property 3: Skill 列表归属正确性**
    - 生成随机 userId，验证返回的 Skill 列表中每个 Skill 的 authorId 都等于该 userId
    - **验证: 需求 2.1**
  - [x]* 5.4 编写属性测试：Skill 列表状态筛选正确性
    - **Property 4: Skill 列表状态筛选正确性**
    - 生成随机 Skill 列表和筛选条件，验证筛选结果中所有 Skill 的 isPublished 状态匹配筛选条件
    - **验证: 需求 2.4**
  - [x]* 5.5 编写属性测试：发布状态切换 Round-Trip
    - **Property 8: 发布状态切换 Round-Trip**
    - 生成随机 Skill 状态，验证 toggle 两次后恢复原始状态
    - **验证: 需求 5.3, 5.6**
  - [x]* 5.6 编写属性测试：发布状态决定操作按钮
    - **Property 9: 发布状态决定操作按钮**
    - 生成随机 isPublished 状态，验证"停止发布"和"重新发布"按钮互斥
    - **验证: 需求 5.1, 5.5**

- [x] 6. 实现 Skill 管理模块 — 详情页 + 版本管理（增强复用）
  - [x] 6.1 创建 `app/dashboard/skills/[id]/page.tsx` — Skill 详情管理页 Server Component
    - 从 `app/publish/[id]/edit/page.tsx` 迁移，移除外层容器
    - 查询增加 `isPublished` 字段和 `packageUrl` 字段
    - 将 isPublished 传递给客户端组件
    - _需求: 2.3, 4.1, 4.2_
  - [x] 6.2 创建 `app/dashboard/skills/[id]/skill-detail-client.tsx` — Skill 详情客户端组件
    - 从 `app/publish/[id]/edit/edit-client.tsx` 迁移
    - 复用 `submitNewVersion` 和 `rollbackVersion` Server Actions
    - 新增"停止发布"/"重新发布"按钮区域（调用 `toggleSkillPublish`）
    - 新增确认对话框（停止发布时说明影响）
    - 版本历史列表增加 `packageUrl` 展示
    - 预留 ZipUpload 组件挂载位置
    - _需求: 4.1, 4.2, 4.4, 4.5, 4.6, 5.1, 5.2, 5.5_
  - [x]* 6.3 编写属性测试：版本列表排序不变量
    - **Property 7: 版本列表排序不变量**
    - 生成随机版本列表，验证排序后相邻元素 createdAt 倒序，且有且仅有一个 isActive 为 true
    - **验证: 需求 4.2**

- [x] 7. 实现 Skill 管理模块 — 新建页 + 编辑器迁移（增强复用）
  - [x] 7.1 创建 `app/dashboard/skills/new/page.tsx` — 新建 Skill 页
    - 从 `app/publish/new/page.tsx` 迁移，移除外层容器
    - 增加入口选择（简单粘贴 / Monaco 编辑器）
    - 发布成功后跳转路径改为 `/dashboard/skills`
    - _需求: 2.1_
  - [x] 7.2 创建 `app/dashboard/skills/new/editor/page.tsx` — Monaco 在线编辑器页
    - 从 `app/publish/editor/page.tsx` 迁移
    - 发布成功后跳转路径改为 `/dashboard/skills`
    - 适配 Dashboard Layout 高度计算
    - _需求: 2.1_

- [x] 8. Checkpoint — 确保 Skill 管理模块功能正常
  - 确保所有测试通过，如有问题请向用户确认。

- [x] 9. 实现 Zip 上传组件和 API（新建）
  - [x] 9.1 创建 `app/api/upload/route.ts` — Zip 文件上传 API Route
    - 处理 multipart/form-data 请求
    - 校验登录状态和角色权限
    - 校验文件格式（.zip）和大小（≤50MB）
    - 存储文件并返回 URL
    - 更新 SkillVersion.packageUrl
    - _需求: 3.2, 3.3, 3.4_
  - [x] 9.2 创建 `components/dashboard/zip-upload.tsx` — Zip 拖拽上传组件
    - Client Component，支持拖拽上传和点击选择
    - 客户端校验文件格式和大小
    - 显示上传进度百分比
    - 错误处理和重试按钮
    - 上传成功后回调 `onUploadComplete`
    - _需求: 3.1, 3.2, 3.3, 3.5, 3.6_
  - [x] 9.3 将 ZipUpload 组件集成到 Skill 详情页
    - 在 `skill-detail-client.tsx` 的版本提交表单下方挂载 ZipUpload 组件
    - 版本提交时关联 zip 包 URL
    - _需求: 3.4, 4.4_
  - [x]* 9.4 编写属性测试：Zip 文件校验正确性
    - **Property 5: Zip 文件校验正确性**
    - 生成随机文件名和文件大小组合，验证校验函数接受 .zip 且 ≤50MB，拒绝其他情况
    - **验证: 需求 3.2, 3.3**
  - [x]* 9.5 编写属性测试：版本号比较正确性
    - **Property 6: 版本号比较正确性**
    - 生成随机 semver 版本号对，验证比较函数正确性和传递性
    - **验证: 需求 4.3**

- [x] 10. 实现用户信息管理页面（新建）
  - [x] 10.1 创建 `lib/actions/profile.ts` — 用户信息 Server Actions
    - `updateProfile(data)`: 校验 session、邮箱唯一性（排除自身）、更新 name 和 email
    - `changePassword(data)`: 校验 session、验证当前密码、验证新密码一致性、bcrypt 加密后更新
    - _需求: 8.4, 8.5, 8.7, 8.8, 8.9, 8.10, 8.11, 8.12, 8.13_
  - [x] 10.2 创建 `app/dashboard/profile/page.tsx` — 用户设置页 Server Component
    - 查询当前用户信息（id, name, email）
    - 渲染 ProfileClient 组件
    - _需求: 8.2_
  - [x] 10.3 创建 `app/dashboard/profile/profile-client.tsx` — 用户设置客户端组件
    - Basic_Info_Section：用户名、邮箱编辑 + 独立"保存"按钮
    - Password_Section：当前密码、新密码、确认密码 + 独立"修改密码"按钮
    - 两个区域独立操作，互不影响
    - 成功/错误提示信息展示
    - 密码修改成功后清空输入字段
    - _需求: 8.2, 8.3, 8.4, 8.6, 8.7, 8.8, 8.9, 8.10, 8.11, 8.12, 8.13_
  - [x]* 10.4 编写属性测试：基本信息更新 Round-Trip
    - **Property 11: 基本信息更新 Round-Trip**
    - 生成随机合法用户名和未被占用邮箱，验证 updateProfile 后数据库值一致
    - **验证: 需求 8.3, 8.4, 8.5, 8.11**
  - [x]* 10.5 编写属性测试：密码修改 Round-Trip
    - **Property 12: 密码修改 Round-Trip**
    - 生成随机合法新密码，验证 changePassword 后新密码 compare 为 true，旧密码为 false
    - **验证: 需求 8.6, 8.7, 8.8, 8.12**
  - [x]* 10.6 编写属性测试：邮箱唯一性约束
    - **Property 13: 邮箱唯一性约束**
    - 生成已被占用邮箱，验证 updateProfile 返回错误且数据库邮箱不变
    - **验证: 需求 8.13**
  - [x]* 10.7 编写属性测试：密码验证失败不变量
    - **Property 14: 密码验证失败不变量**
    - 生成错误的当前密码，验证 changePassword 返回错误且密码哈希不变
    - **验证: 需求 8.9**
  - [x]* 10.8 编写属性测试：两个保存操作互不影响
    - **Property 15: 两个保存操作互不影响**
    - 分别执行 updateProfile 和 changePassword，验证互不影响对方字段
    - **验证: 需求 8.2, 8.4, 8.7**

- [x] 11. 迁移爬取管理到 Dashboard 布局（迁移）
  - [x] 11.1 调整 `app/dashboard/scrape/page.tsx` — 爬取管理页
    - 移除外层 `max-w-4xl` 容器，适配 Dashboard Layout
    - 保持现有数据源选择、爬取任务提交和任务列表功能不变
    - 页面层增加 ADMIN 角色校验
    - _需求: 7.1, 7.2, 7.3_

- [x] 12. 设置旧路径重定向（新建）
  - [x] 12.1 将 `app/publish/page.tsx` 替换为重定向到 `/dashboard/skills`
    - _需求: 6.4_
  - [x] 12.2 将 `app/publish/new/page.tsx` 替换为重定向到 `/dashboard/skills/new`
    - _需求: 6.4_
  - [x] 12.3 将 `app/publish/editor/page.tsx` 替换为重定向到 `/dashboard/skills/new/editor`
    - _需求: 6.4_
  - [x] 12.4 将 `app/publish/[id]/edit/page.tsx` 替换为重定向到 `/dashboard/skills/[id]`
    - _需求: 6.4_

- [x] 13. 最终 Checkpoint — 确保所有功能正常
  - 确保所有测试通过，如有问题请向用户确认。

## 备注

- 标记 `*` 的子任务为可选，可跳过以加速 MVP
- 每个任务标注了对应的需求编号，确保可追溯
- `lib/actions/publish.ts` 和 `lib/actions/version.ts` 中的 Server Actions 直接复用不修改
- Checkpoint 任务用于阶段性验证，确保增量开发的稳定性
- 属性测试验证设计文档中定义的正确性属性
