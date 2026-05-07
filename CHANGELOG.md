# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- Initial open-source release
- Next.js 14 web application with skill browsing, search, rankings, and categories
- CLI (`sklhub`) for installing skills into agent workspaces
- Multi-platform scraper engine (ClawHub, SkillsMP, Tencent, SkillHub.club)
- GitHub sync for skill metadata and file tree
- Docker standalone deployment (built-in PostgreSQL + Redis)
- Skill publishing with zip upload and Monaco editor
- Security scanning for published skills
- pgvector-based semantic search
- i18n support (zh/en)
- User dashboard with favorites, subscriptions, and skill management
- GitHub Actions CI pipeline

### Fixed
- CLI install now resolves correct GitHub URL via API for monorepo skills
- CLI install downloads all files (not just SKILL.md) for multi-file skills
