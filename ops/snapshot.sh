#!/usr/bin/env bash
# Only publish a recovery point after restoring it successfully in isolation.
set -euo pipefail
umask 077
: "${BACKUP_ROOT:?}" "${DB_CONTAINER:?}" "${DB_NAME:?}"
[[ $BACKUP_ROOT == /* && -d $BACKUP_ROOT && ! -L $BACKUP_ROOT ]]
[[ $(stat -c '%a:%u' "$BACKUP_ROOT") == "700:$(id -u)" ]] || { echo 'Expected private backup root (0700)' >&2; exit 1; }
[[ $DB_CONTAINER =~ ^[a-zA-Z0-9][a-zA-Z0-9_.-]*$ && $DB_NAME =~ ^[a-zA-Z0-9_]+$ ]]
exec 9>"$BACKUP_ROOT/.lock"
flock -n 9 || { echo 'Backup busy' >&2; exit 1; }
ops=$(cd "$(dirname "$0")" && pwd)
stamp=$(date -u +%Y%m%dT%H%M%SZ)
pending=$(mktemp -d "$BACKUP_ROOT/.pending-XXXXXXXX")
bash "$ops/recovery.sh" backup "$DB_CONTAINER" "$DB_NAME" "$pending/copy"
bash "$ops/recovery.sh" verify "$pending/copy"
name="$DB_NAME-$stamp-${pending##*-}"
mv -T "$pending/copy" "$BACKUP_ROOT/$name"
rmdir "$pending"
printf '%s\n' "$name" >"$BACKUP_ROOT/.latest-new"
mv -T "$BACKUP_ROOT/.latest-new" "$BACKUP_ROOT/$DB_NAME.latest"
echo "Verified snapshot $name"
