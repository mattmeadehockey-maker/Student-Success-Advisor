#!/bin/sh
# Restores the database from a backup when asked, before the app starts. To ask, put the backup's file name in
# <data folder>/RESTORE_FROM (for example `app-2026-12-01.db`, one of the files in <data folder>/backups) and
# restart. The database being replaced is kept in <data folder>/replaced/, never deleted.
DATA_DIR="${DATA_DIR:-/app/data}"
flag="$DATA_DIR/RESTORE_FROM"
[ -f "$flag" ] || exit 0

name="$(tr -d '[:space:]' < "$flag")"
rm -f "$flag"
case "$name" in
  app-[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9].db) ;;
  *) echo "RESTORE_FROM: '$name' isn't a backup file name (app-YYYY-MM-DD.db); starting with the current database."; exit 0 ;;
esac
src="$DATA_DIR/backups/$name"
if [ ! -f "$src" ]; then
  echo "RESTORE_FROM: $name isn't in the backups folder; starting with the current database."
  exit 0
fi

stamp="$(date -u +%Y%m%d%H%M%S)"
mkdir -p "$DATA_DIR/replaced"
for f in app.db app.db-wal app.db-shm; do
  [ -f "$DATA_DIR/$f" ] && mv "$DATA_DIR/$f" "$DATA_DIR/replaced/$f.$stamp"
done
cp "$src" "$DATA_DIR/app.db"
echo "Restored $name. The database it replaced is in $DATA_DIR/replaced/ (*.$stamp)."
exit 0
