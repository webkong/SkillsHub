# API Reference

## CLI Install API

### GET /api/cli/install/:author/:slug

Resolve skill metadata and download information.

**Parameters:**

| Param | Type | Description |
|-------|------|-------------|
| author | string | Skill author (namespace or GitHub owner) |
| slug | string | Skill slug |

**Query Parameters:**

| Param | Type | Description |
|-------|------|-------------|
| agents | string | Comma-separated agent keys (e.g. `claude,kiro`) |
| format | string | `sh` for shell installer script |

**Response (JSON):**

```json
{
  "id": "cuid",
  "name": "Skill Name",
  "slug": "skill-slug",
  "version": "1.0.0",
  "author": "@author",
  "githubUrl": "https://github.com/owner/repo/tree/main/path",
  "downloadUrl": "https://...",
  "selectedAgents": ["claude", "kiro"]
}
```

**Response (Shell, format=sh):**

Returns a self-contained shell script that downloads and installs the skill.

```bash
curl -sL "https://skillshub.dev/api/cli/install/author/slug?agents=claude&format=sh" | bash
```

---

### GET /api/cli/list

List available skills for CLI.

---

### GET /api/cli/stack/:slug

Get skill stack details for batch installation.

**Response:**

```json
{
  "id": "cuid",
  "name": "Stack Name",
  "slug": "stack-slug",
  "items": [
    { "skillId": "...", "skillName": "...", "version": "1.0.0" }
  ]
}
```

---

## Search API

### GET /api/search?q=:query

Full-text search for skills.

**Query Parameters:**

| Param | Type | Description |
|-------|------|-------------|
| q | string | Search query |
| category | string | Filter by category slug |
| sort | string | `relevance`, `stars`, `downloads`, `newest` |
| page | number | Page number (default 1) |

---

### GET /api/search/suggestions?q=:query

Autocomplete suggestions.

---

## Rankings API

### GET /api/rankings

Get skill rankings.

**Query Parameters:**

| Param | Type | Description |
|-------|------|-------------|
| period | string | `daily`, `weekly`, `monthly`, `all` |
| category | string | Filter by category slug |

---

## Home API

### GET /api/home

Homepage data (featured skills, categories, stats).

---

## Rate Limits

| Endpoint | Limit | Window |
|----------|-------|--------|
| /api/cli/install/* | 30 req/min | Per IP, sliding window |
| /api/skills/install/* | 30 req/min | Per IP, sliding window |
| /api/search | 60 req/min | Per IP, sliding window |
| /api/rankings | 30 req/min | Per IP, sliding window |
| /api/home | 60 req/min | Per IP, sliding window |

**Behavior:**
- Rate limits use Redis-backed sliding window counters
- When Redis is unavailable, requests are allowed through (fail-open)
- Rate-limited responses return HTTP 429 with JSON body: `{ "error": "请求过于频繁，请稍后重试" }`
- The `CACHE_TTL.RATE_LIMIT` constant (60s) controls the window duration

**Headers:**
- No `X-RateLimit-*` headers are currently returned (planned for future)

**CLI behavior:**
- The CLI uses `fetchWithRetry` with 3 retries and exponential backoff
- On 429, the CLI will retry after a delay
