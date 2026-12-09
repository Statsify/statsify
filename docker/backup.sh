#!/usr/bin/env bash
set -euo pipefail
umask 077

BACKUP_ROOT=/backups
DAILY_KEEP=2
WEEKLY_KEEP=2
SUNDAY=7

name=$(date -u +%Y-%m-%dT%H%M%SZ)
partial="$BACKUP_ROOT/partial"

rm -rf "$partial"
mkdir -p "$partial" "$BACKUP_ROOT/daily" "$BACKUP_ROOT/weekly"

mongodump --config=/run/secrets/mongo-backup --archive="$partial/mongo.archive.gz" --gzip --quiet
gzip -c /redis/dump.rdb > "$partial/redis.rdb.gz"
mv -T "$partial" "$BACKUP_ROOT/daily/$name"

if [ "$(date -u +%u)" -eq "$SUNDAY" ]; then
  cp -alT "$BACKUP_ROOT/daily/$name" "$BACKUP_ROOT/weekly/$name"
fi

prune() {
  find "$1" -mindepth 1 -maxdepth 1 -type d | sort | head -n -"$2" | xargs -r rm -rf
}

prune "$BACKUP_ROOT/daily" "$DAILY_KEEP"
prune "$BACKUP_ROOT/weekly" "$WEEKLY_KEEP"
echo "backup $name done"
