#!/bin/bash
#
# PostgreSQL 数据库备份脚本（通过 Docker 容器执行）
#
# 用法:
#   ./scripts/backup-db.sh                              # 备份
#   ./scripts/backup-db.sh /path/to/dir                 # 备份到指定目录
#   ./scripts/backup-db.sh --restore latest             # 恢复最近一次
#   ./scripts/backup-db.sh --restore backups/xxx.sql.gz # 恢复指定文件
#

set -e

# 从 .env 读取配置
if [ -f .env ]; then
  export $(grep -v '^#' .env | grep -E '^(DB_USER|DB_PASSWORD)=' | xargs)
fi

DB_USER="${DB_USER:-skillshub}"
DB_PASSWORD="${DB_PASSWORD:-skillshub123}"
DB_NAME="skillshub"

# 自动检测 postgres 容器名（支持 docker-compose 项目名前缀）
CONTAINER=$(docker ps --format '{{.Names}}' | grep -i postgres | head -1)
if [ -z "$CONTAINER" ]; then
  echo "Error: No running postgres container found"
  exit 1
fi

BACKUP_DIR="${1:-backups}"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
BACKUP_FILE="$BACKUP_DIR/${DB_NAME}_${TIMESTAMP}.sql.gz"

# ── 恢复模式 ──────────────────────────────────────────
if [ "$1" = "--restore" ]; then
  TARGET="$2"

  if [ "$TARGET" = "latest" ]; then
    TARGET=$(ls -t backups/*.sql.gz 2>/dev/null | head -1)
    if [ -z "$TARGET" ]; then
      echo "Error: No backup files found in backups/"
      exit 1
    fi
  fi

  if [ ! -f "$TARGET" ]; then
    echo "Error: File not found: $TARGET"
    exit 1
  fi

  echo "Restoring from: $TARGET"
  echo "Container: $CONTAINER"
  echo "Database: $DB_NAME"
  read -p "This will OVERWRITE the database. Continue? [y/N] " confirm
  if [ "$confirm" != "y" ] && [ "$confirm" != "Y" ]; then
    echo "Cancelled."
    exit 0
  fi

  gunzip -c "$TARGET" | docker exec -i -e PGPASSWORD="$DB_PASSWORD" "$CONTAINER" \
    psql -U "$DB_USER" -d "$DB_NAME" --quiet
  echo "✓ Restored from $TARGET"
  exit 0
fi

# ── 备份模式 ──────────────────────────────────────────
# 如果第一个参数不是 --restore，当作备份目录
if [ "$1" ] && [ "$1" != "--restore" ]; then
  BACKUP_DIR="$1"
  BACKUP_FILE="$BACKUP_DIR/${DB_NAME}_${TIMESTAMP}.sql.gz"
fi

mkdir -p "$BACKUP_DIR"

echo "Container: $CONTAINER"
echo "Database: $DB_NAME"
echo "Output: $BACKUP_FILE"

docker exec -e PGPASSWORD="$DB_PASSWORD" "$CONTAINER" \
  pg_dump -U "$DB_USER" -d "$DB_NAME" \
  --no-owner --no-privileges --clean --if-exists \
  | gzip > "$BACKUP_FILE"

SIZE=$(ls -lh "$BACKUP_FILE" | awk '{print $5}')
echo "✓ Backup complete: $BACKUP_FILE ($SIZE)"

# 清理 30 天前的备份
find "$BACKUP_DIR" -name "*.sql.gz" -mtime +30 -delete 2>/dev/null && \
  echo "✓ Cleaned backups older than 30 days" || true
