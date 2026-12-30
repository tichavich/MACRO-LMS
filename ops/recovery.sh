#!/usr/bin/env bash
# MariaDB Docker backup and non-destructive, isolated restore drill.
set -euo pipefail
umask 077
export LC_ALL=C
ops=$(cd "$(dirname "$0")" && pwd)
die(){ echo "$1" >&2; exit 1; }
sql(){
  docker exec "$1" sh -ec 'export MYSQL_PWD="${MARIADB_ROOT_PASSWORD:?}"; exec mariadb -uroot -N -B "$1" -e "$2"' sh "$2" "$3"
}
dump(){
  docker exec "$1" sh -ec 'export MYSQL_PWD="${MARIADB_ROOT_PASSWORD:?}"; exec mariadb-dump -uroot --single-transaction --hex-blob --skip-comments --order-by-primary --skip-extended-insert "$1"' sh "$2"
}
summary(){
  sql "$1" "$2" 'SELECT (SELECT COUNT(*) FROM artifact_version),(SELECT COUNT(*) FROM result_version),(SELECT COUNT(*) FROM unit_version),(SELECT COUNT(*) FROM file_object),(SELECT COUNT(*) FROM export_item),(SELECT COUNT(*) FROM export_item WHERE status="ACCEPTED")'
}
schema(){
  sql "$1" "$2" 'SELECT MAX(filename) FROM schema_migration'
}
case "${1:-}" in
backup)
  [[ $# == 4 && $2 =~ ^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$ && $3 =~ ^[a-zA-Z0-9_]+$ ]] || die 'backup CONTAINER DATABASE NEW_DIRECTORY'
  src=$2; db=$3
  mkdir -m 700 -- "$4" || die 'Choose a new private directory'
  cd -- "$4"
  sql "$src" "$db" 'SELECT SUBSTRING_INDEX(VERSION(),".",2)' > mariadb
  grep -Eq '^(10\.6|11\.4)$' mariadb || die 'Unsupported MariaDB release'
  schema "$src" "$db" > schema
  grep -Eq '^(029_school_consent|030_worker_cycle|031_worker_job|033_import_retention|034_draft_key|035_quiz_attempt|036_question_bank|037_exam_order|038_quiz_decision)\.sql$' schema || die 'Expected P10 to P15 schema'
  date -u +%FT%TZ > created
  summary "$src" "$db" > counts
  dump "$src" "$db" | gzip -n > data.sql.gz
  gzip -t data.sql.gz
  [[ $(summary "$src" "$db") == "$(cat counts)" ]] || die 'Write activity during backup. Quiesce writers and retry'
  sha256sum data.sql.gz counts schema mariadb created > SHA256SUMS
  echo "Backup complete $(cat created) $(cat schema)"
  ;;
verify)
  [[ $# == 2 ]] || die 'verify DIRECTORY'
  cd -- "$2"
  [[ -f SHA256SUMS ]] || die 'Missing manifest'
  sha256sum data.sql.gz counts schema mariadb created | cmp - SHA256SUMS || die 'Backup checksum mismatch'
  gzip -t data.sql.gz
  version=$(cat mariadb)
  [[ $version == 10.6 || $version == 11.4 ]] || die 'Unexpected release'
  export MARIADB_ROOT_PASSWORD
  MARIADB_ROOT_PASSWORD=$(openssl rand -hex 24)
  db=macrotest
  target=$(docker run -d --rm --network none -e MARIADB_ROOT_PASSWORD -e MARIADB_DATABASE="$db" "mariadb:$version" --character-set-server=utf8mb4 --collation-server=utf8mb4_unicode_520_ci)
  trap 'docker stop "$target" >/dev/null' EXIT
  for i in {1..60}; do
    if docker exec "$target" healthcheck.sh --connect --innodb_initialized >/dev/null 2>&1;then break;fi
    sleep 1
  done
  docker exec "$target" healthcheck.sh --connect --innodb_initialized >/dev/null
  gzip -dc data.sql.gz | docker exec -i "$target" sh -ec 'export MYSQL_PWD="$MARIADB_ROOT_PASSWORD"; exec mariadb -uroot macrotest'
  [[ $(schema "$target" "$db") == "$(cat schema)" ]] || die 'Schema mismatch'
  [[ $(summary "$target" "$db") == "$(cat counts)" ]] || die 'Row count mismatch'
  echo "Restored artifacts results versions files items receipts = $(cat counts)"
  [[ $(dump "$target" "$db" | sha256sum) == "$(gzip -dc data.sql.gz | sha256sum)" ]] || die 'Logical dump mismatch'
  echo 'T34 full dump matches'
  # Verify every declared foreign key, including compound school-scoped keys.
  sql "$target" "$db" "SET SESSION group_concat_max_len=65535;
    SELECT CONCAT('SELECT COUNT(*) FROM \`',TABLE_NAME,'\` c WHERE ',
    GROUP_CONCAT(CONCAT('c.\`',COLUMN_NAME,'\` IS NOT NULL') ORDER BY ORDINAL_POSITION SEPARATOR ' AND '),
    ' AND NOT EXISTS (SELECT 1 FROM \`',REFERENCED_TABLE_NAME,'\` p WHERE ',
    GROUP_CONCAT(CONCAT('p.\`',REFERENCED_COLUMN_NAME,'\`=c.\`',COLUMN_NAME,'\`') ORDER BY ORDINAL_POSITION SEPARATOR ' AND '),');')
    FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND REFERENCED_TABLE_NAME IS NOT NULL
    GROUP BY TABLE_NAME,CONSTRAINT_NAME,REFERENCED_TABLE_NAME" |
    docker exec -i "$target" sh -ec 'export MYSQL_PWD="$MARIADB_ROOT_PASSWORD"; exec mariadb -uroot -N -B macrotest' |
    awk '$1!=0{bad=1} END{if(!NR || bad) exit 1; print NR,"foreign keys checked"}'
  if [[ ${PILOT_CHECK:-0} == 1 ]];then
    for count in $(cat counts);do ((count>0)) || die 'Incomplete pilot fixture';done
    matches=$(sql "$target" "$db" "SELECT COUNT(*) FROM export_item i JOIN result_version r ON i.result_id=r.id JOIN school_member m ON r.member_id=m.id JOIN export_batch b ON b.id=i.batch_id WHERE m.student_code='0001' AND i.status='ACCEPTED' AND i.receipt IS NOT NULL AND i.score='18.40' AND JSON_VALUE(r.snapshot,'$.result.development')='86.80' AND JSON_VALUE(r.snapshot,'$.result.o')='92' AND LOCATE('0001,OUTCOME-03,18.40,20.00',b.csv)>0")
    ((matches>0)) || die 'Missing accepted pilot score'
    [[ $(sql "$target" "$db" 'SELECT COUNT(*) FROM artifact_version a JOIN file_object f ON a.file_id=f.id WHERE OCTET_LENGTH(f.content)>0') -gt 0 ]] || die 'Missing linked file'
  fi
  docker exec -i "$target" sh -ec 'export MYSQL_PWD="$MARIADB_ROOT_PASSWORD"; exec mariadb -uroot macrotest' < "$ops/invalidate-restored-access.sql"
  [[ $(sql "$target" "$db" 'SELECT (SELECT COUNT(*) FROM session WHERE revoked_at IS NULL)+(SELECT COUNT(*) FROM invite WHERE used_at IS NULL)+(SELECT COUNT(*) FROM school_consent)') == 0 ]] || die 'Old access remains active'
  echo "Restored access invalidated on isolated copy only. Drill duration ${SECONDS}s"
  ;;
*) die 'Use backup CONTAINER DATABASE NEW_DIRECTORY or verify DIRECTORY';;
esac
