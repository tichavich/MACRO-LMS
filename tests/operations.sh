#!/usr/bin/env bash
set -euo pipefail
: "${SOURCE_DB:?}"
[[ $TEST_DB_NAME == macrotest && $DB_HOST == 127.0.0.1 && $DB_NAME == macrodev ]]
[[ $(docker port "$SOURCE_DB" 3306/tcp) == "127.0.0.1:$DB_PORT" ]]
work=$(mktemp -d)
cleanup(){
  if [[ -n ${server:-} ]];then kill "$server" 2>/dev/null || true; wait "$server" || true;fi
  find "$work" -depth -delete
}
trap cleanup EXIT
db(){
  docker exec -i "$SOURCE_DB" sh -ec 'export MYSQL_PWD="$MARIADB_ROOT_PASSWORD";exec mariadb -uroot'
}
db <<'SQL'
CREATE DATABASE macrostage CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_520_ci;
GRANT ALL ON macrostage.* TO 'macrodev'@'%';
SQL
export HOST=127.0.0.1 PORT=4329 ORIGIN=https://school.example.org NODE_ENV=production
export DB_CONTAINER="$SOURCE_DB" DB_NAME=macrostage BACKUP_ROOT="$work" MAX_BACKUP_HOURS=26
export ENABLE_AI=false ENABLE_MIS_API=false ENABLE_PUBLICATION=false ENABLE_DEMO_SEED=false
reject(){ if "$@"; then echo 'Expected rejection' >&2; exit 1; fi; }
node db/migrate.ts
db <<< "INSERT INTO macrostage.school(code,name) VALUES ('pilot','Demo')"
node ops/service.mjs preflight
reject env ENABLE_DEMO_SEED=true node ops/service.mjs preflight
reject env ORIGIN=http://school.example.org node ops/service.mjs preflight
node server.mjs &
server=$!
for i in {1..20};do
 if curl -fs "http://127.0.0.1:$PORT/health/ready" >/dev/null; then break;fi
 sleep 1
done
kill -0 "$server"
reject node ops/service.mjs health
node src/worker/index.ts --once
node ops/service.mjs health
db <<< 'UPDATE macrostage.worker_cycle SET finished_at=UTC_TIMESTAMP()-INTERVAL 5 MINUTE'
reject node ops/service.mjs health
node src/worker/index.ts --once
node ops/service.mjs health
reject node ops/service.mjs backup-age
bash ops/snapshot.sh
node ops/service.mjs backup-age
reject env MAX_BACKUP_HOURS=0.00001 node ops/service.mjs backup-age
reject flock "$work/.lock" bash ops/snapshot.sh
reject env DB_CONTAINER='invalid/name' bash ops/snapshot.sh
node ops/service.mjs backup-age
echo "P12.4 service health, verified backup, age and lock OK"
