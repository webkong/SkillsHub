# 贡献指南

感谢你考虑参与 SkillsHub。我们欢迎 bug 报告、文档改进、测试补充和聚焦的小功能贡献。

## 开发环境

1. Fork 并克隆仓库。
2. 安装依赖：

   ```bash
   pnpm install
   ```

3. 复制环境变量：

   ```bash
   cp .env.example .env
   ```

4. 启动本地服务：

   ```bash
   docker compose up -d postgres redis
   ```

5. 初始化数据库：

   ```bash
   pnpm exec prisma db push
   pnpm exec prisma db seed
   ```

6. 启动开发服务：

   ```bash
   pnpm dev
   ```

## 分支和提交

- 使用小而聚焦的分支。
- 提交信息尽量清晰，例如 `Add zip skill upload docs`。
- 不要把无关格式化或重构混入功能提交。

## Pull Request

提交 PR 前建议运行：

```bash
pnpm exec vitest run
pnpm build
```

如果存在已知的无关失败，请在 PR 描述中写清楚命令和输出。

一个好的 PR 应包含：

- 改了什么。
- 为什么改。
- UI 改动的截图或短视频。
- 已运行的测试。
- 数据迁移、环境变量或部署注意事项。

## 代码风格

- TypeScript 优先。
- 遵循 `app/`、`components/`、`lib/` 中已有模式。
- 可复用的服务端领域逻辑放在 `lib/`。
- Route handler 保持轻量：校验输入、调用领域逻辑、返回响应。
- 优先复用已有校验器和工具函数，避免重复解析逻辑。

## 测试

项目使用 Vitest 和 fast-check。以下场景建议补测试：

- 校验规则。
- 安全敏感行为。
- 数据转换。
- API 契约变化。

纯 UI 改动至少运行最相关测试和 `pnpm build`。

## 数据库变更

修改 Prisma schema 时：

1. 更新 `prisma/schema.prisma`。
2. 在 PR 中说明迁移路径。
3. 如安装流程变化，同步更新 seed 或文档。

## 安全敏感改动

涉及认证、上传、包安装、GitHub token、文件解析或安全扫描的改动应包含：

- 负向测试用例。
- 清晰的校验和失败行为。
- 不在日志或客户端响应中暴露敏感信息。

也请阅读 [SECURITY.zh-CN.md](SECURITY.zh-CN.md)。
