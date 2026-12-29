#!/usr/bin/env bash
set -euo pipefail
: "${SOURCE_DB:?missing test container}" "${SOURCE_VERSION:?missing test version}"
temp=$(mktemp -d)
trap 'find "$temp" -depth -delete' EXIT
bash ops/recovery.sh backup "$SOURCE_DB" macrotest "$temp/backup"
cp -r "$temp/backup" "$temp/bad"
printf 'damaged' >> "$temp/bad/data.sql.gz"
if bash ops/recovery.sh verify "$temp/bad" >"$temp/error" 2>&1;then exit 1;fi
grep -q 'checksum mismatch' "$temp/error"
echo 'Corrupt copy rejected before restore'
PILOT_CHECK=1 bash ops/recovery.sh verify "$temp/backup"
# Synthetic pilot fixtures only. The second clone is mapped exclusively to localhost.
bash tests/database.sh "$SOURCE_VERSION" bash tests/restored.sh "$temp/backup"
