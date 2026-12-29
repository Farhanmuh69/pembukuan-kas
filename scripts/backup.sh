#!/bin/sh
# butuh MongoDB Database Tools (mongodump)
cd "$(dirname "$0")/.." || exit 1
MONGO_URL=$(grep '^MONGO_URL=' .env | cut -d= -f2-)
mkdir -p backup
mongodump --uri="$MONGO_URL" --gzip --archive="backup/donat57-$(date +%F).gz"
find backup -name '*.gz' -mtime +30 -delete
