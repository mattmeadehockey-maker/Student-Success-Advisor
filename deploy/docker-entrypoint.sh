#!/bin/sh
# Starts as root only to hand the mounted volume to the unprivileged `node` user, then drops to it.
set -e

mkdir -p /app/data
chown -R node:node /app/data

run_as_node() { setpriv --reuid=node --regid=node --clear-groups "$@"; }

# A restore asked for with data/RESTORE_FROM happens now, before anything opens the database.
run_as_node sh /usr/local/bin/restore-pending.sh

# Daily database backup, in the background; it exits with the container.
run_as_node node_modules/.bin/tsx src/features/data/lib/backup-cli.ts --loop &

exec setpriv --reuid=node --regid=node --clear-groups node_modules/.bin/next start -H 0.0.0.0 -p 8080
