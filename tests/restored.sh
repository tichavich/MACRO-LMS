#!/usr/bin/env bash
set -euo pipefail
: "${SOURCE_DB:?missing test container}"
[[ $DB_HOST == 127.0.0.1 && $TEST_DB_NAME == macrotest && $DB_NAME == macrodev ]]
[[ $(docker port "$SOURCE_DB" 3306/tcp) == "127.0.0.1:$DB_PORT" ]]
db(){
  docker exec -i "$SOURCE_DB" sh -ec 'export MYSQL_PWD="$MARIADB_ROOT_PASSWORD"; exec mariadb -uroot -NB macrotest'
}
[[ $(db <<< 'SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE()') == 0 ]]
(cd "$1" && sha256sum data.sql.gz counts schema mariadb created | cmp - SHA256SUMS)
gzip -dc "$1/data.sql.gz" | db
db <ops/invalidate-restored-access.sql
export DB_NAME=macrotest HOST=127.0.0.1 PORT=4328 ORIGIN=http://127.0.0.1:4328
export ENABLE_AI=false ENABLE_PUBLICATION=false ENABLE_MIS_API=false ENABLE_DEMO_SEED=false
node server.mjs &
server=$!
trap 'kill "$server" 2>/dev/null || true; wait "$server" || true' EXIT
for i in {1..30};do
  kill -0 "$server"
  if curl --silent --fail "$ORIGIN/health/live" | grep -q '"live"';then break;fi
  sleep 1
done
kill -0 "$server"
curl --silent --fail "$ORIGIN/health/live" | grep -q '"live"'
curl --silent --fail "$ORIGIN/health/ready" | grep -q '"ready"'
[[ $(curl -s -o /dev/null -w '%{http_code}' -H "Origin: $ORIGIN" -H 'Content-Type: application/json' -d '{}' "$ORIGIN/api/v1/home") == 401 ]]
[[ $(db <<< "SELECT COUNT(*) FROM quiz_attempt WHERE closed_ms IS NOT NULL AND released_ms IS NOT NULL AND JSON_LENGTH(responses)>0 AND JSON_LENGTH(grading)>0") -gt 0 ]]
[[ $(db <<< 'SELECT COUNT(*) FROM question_bank WHERE JSON_VALID(question)') -gt 0 ]]
[[ $(db <<< 'SELECT COUNT(*) FROM quiz_decision WHERE JSON_VALID(previous_attempt)') -gt 0 ]]
[[ $(db <<< 'SELECT COUNT(*) FROM quiz_attempt WHERE JSON_LENGTH(question_order)>0') -gt 0 ]]
before=$(db <<< 'SELECT COUNT(*) FROM export_item')
node src/worker/index.ts --once
after=$(db <<< 'SELECT COUNT(*) FROM export_item')
[[ "$before" == "$after" && "$after" -gt 0 ]]
[[ $(db <<< 'SELECT COUNT(*) FROM school s LEFT JOIN worker_cycle w ON s.id=w.school_id WHERE w.succeeded_at IS NULL OR w.failures>0 OR w.pending>0') == 0 ]]
echo 'Restored web, authentication, worker and unchanged export totals OK'
