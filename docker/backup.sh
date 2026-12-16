#!/usr/bin/env bash
set -eu
cd /backups
trap 'rm -rf partial' EXIT

rm -rf partial
mkdir partial
mongodump --config=/run/secrets/mongo-backup --archive=partial/mongo.archive.gz --gzip --quiet
gzip -c /redis/dump.rdb > partial/redis.rdb.gz

rm -rf previous
if [ -d latest ]; then mv latest previous; fi
mv partial latest

if [ "$(date -u +%A)" = Sunday ]; then
  rm -rf weekly
  cp -al latest weekly
fi
