#!/bin/bash
#
# SkillsHub 数据流水线
#
# 完整流程:
#   1. 备份数据库
#   2. 爬取数据（clawhub / skillhub_club / tencent）
#   3. 补齐 SKILLHUB_CLUB 的 githubUrl
#   4. 标准化所有 githubUrl
#   5. 自动分类未分类的 skill
#   6. 同步 GitHub 信息（stars/topics）
#
# 用法:
#   ./scripts/pipeline.sh              # 执行全部步骤
#   ./scripts/pipeline.sh --step 3     # 从第 3 步开始
#   ./scripts/pipeline.sh --only 4,5   # 只执行第 4、5 步
#   ./scripts/pipeline.sh --skip-scrape # 跳过爬取（最耗时的步骤）
#

set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
cd "$PROJECT_DIR"

LOG_DIR="logs"
mkdir -p "$LOG_DIR"
LOG_FILE="$LOG_DIR/pipeline_$(date +%Y%m%d_%H%M%S).log"

# 解析参数
START_STEP=1
ONLY_STEPS=""
SKIP_SCRAPE=false
SCRAPE_SOURCES="clawhub,skillhub_club"

for arg in "$@"; do
  case "$arg" in
    --step) shift; START_STEP="$1"; shift ;;
    --only) shift; ONLY_STEPS="$1"; shift ;;
    --skip-scrape) SKIP_SCRAPE=true ;;
    --sources) shift; SCRAPE_SOURCES="$1"; shift ;;
  esac
done

should_run() {
  local step=$1
  if [ -n "$ONLY_STEPS" ]; then
    echo "$ONLY_STEPS" | grep -q "$step" && return 0 || return 1
  fi
  [ "$step" -ge "$START_STEP" ]
}

log() {
  local msg="[$(date '+%H:%M:%S')] $1"
  echo "$msg"
  echo "$msg" >> "$LOG_FILE"
}

run_step() {
  local step=$1
  local name=$2
  shift 2
  if ! should_run "$step"; then
    return 0
  fi
  log "━━━ Step $step: $name ━━━"
  if "$@" >> "$LOG_FILE" 2>&1; then
    log "✓ Step $step complete"
  else
    log "✗ Step $step failed (exit $?)"
    return 1
  fi
}

log "Pipeline started"
log "Log: $LOG_FILE"
echo ""

# ── Step 1: 备份数据库 ────────────────────────────────
run_step 1 "Backup database" ./scripts/backup-db.sh

# ── Step 2: 爬取数据 ─────────────────────────────────
if should_run 2 && [ "$SKIP_SCRAPE" = false ]; then
  log "━━━ Step 2: Scrape data ($SCRAPE_SOURCES) ━━━"
  # 通过 API 触发爬取任务
  IFS=',' read -ra SOURCES <<< "$SCRAPE_SOURCES"
  SOURCES_JSON=$(printf '"%s",' "${SOURCES[@]}")
  SOURCES_JSON="[${SOURCES_JSON%,}]"

  RESPONSE=$(curl -s -X POST "http://localhost:3000/api/admin/scrape/jobs" \
    -H "Content-Type: application/json" \
    -d "{\"sources\": $SOURCES_JSON, \"mode\": \"full\"}" 2>&1)

  JOB_ID=$(echo "$RESPONSE" | grep -o '"jobId":"[^"]*"' | cut -d'"' -f4)

  if [ -z "$JOB_ID" ]; then
    log "✗ Failed to start scrape job: $RESPONSE"
  else
    log "Scrape job started: $JOB_ID"
    log "Waiting for scrape to complete..."

    # 轮询等待完成
    while true; do
      sleep 30
      STATUS=$(curl -s "http://localhost:3000/api/admin/scrape/jobs/$JOB_ID" 2>/dev/null \
        | grep -o '"status":"[^"]*"' | cut -d'"' -f4)

      case "$STATUS" in
        COMPLETED)
          log "✓ Scrape job completed"
          break
          ;;
        FAILED)
          log "✗ Scrape job failed"
          break
          ;;
        *)
          PROCESSED=$(curl -s "http://localhost:3000/api/admin/scrape/jobs/$JOB_ID" 2>/dev/null \
            | grep -o '"processedCount":[0-9]*' | cut -d: -f2)
          log "  Scraping... processed: ${PROCESSED:-0}"
          ;;
      esac
    done
  fi
elif should_run 2; then
  log "━━━ Step 2: Scrape data (SKIPPED) ━━━"
fi

# ── Step 3: 补齐 SKILLHUB_CLUB 的 githubUrl ──────────
run_step 3 "Sync SKILLHUB_CLUB GitHub URLs" \
  npx tsx scripts/sync-skillhub-github-urls.ts --concurrency 5

# ── Step 4: 标准化所有 githubUrl ──────────────────────
run_step 4 "Normalize GitHub URLs" \
  npx tsx scripts/normalize-github-urls.ts

# ── Step 5: 自动分类 ─────────────────────────────────
run_step 5 "Auto-categorize skills" \
  npx tsx scripts/auto-categorize.ts

# ── Step 6: 同步 skillhub.club 分类数据 ──────────────
run_step 6 "Sync SkillHub.club categories" \
  npx tsx scripts/sync-skillhub-categories.ts

# ── Step 7: GitHub 信息同步（stars/topics）────────────
if should_run 7; then
  log "━━━ Step 7: GitHub info sync ━━━"
  RESPONSE=$(curl -s -X POST "http://localhost:3000/api/admin/scrape/github-sync" \
    -H "Content-Type: application/json" \
    -d '{"limit": 5000}' 2>&1)
  log "GitHub sync triggered: $RESPONSE"
  log "✓ Step 7 started (runs in background)"
fi

echo ""
log "Pipeline finished"
log "Log saved to: $LOG_FILE"
