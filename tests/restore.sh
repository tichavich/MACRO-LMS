#!/bin/bash
# Run only in a disposable tests/database.sh instance with completed fixtures.
set -euo pipefail
: "${SOURCE_DB:?missing test container}" "${SOURCE_VERSION:?missing test version}"
target=$(docker run -d --rm --network none -e MARIADB_ROOT_PASSWORD -e MARIADB_DATABASE=macrotest "mariadb:$SOURCE_VERSION" --character-set-server=utf8mb4 --collation-server=utf8mb4_unicode_520_ci)
trap 'docker stop "$target" >/dev/null' EXIT
for i in {1..60};do
 if docker exec "$target" healthcheck.sh --connect --innodb_initialized >/dev/null 2>&1;then break;fi
 sleep 1
done
backup(){
 docker exec "$1" sh -c 'MYSQL_PWD="$MARIADB_ROOT_PASSWORD" mariadb-dump -uroot --single-transaction --hex-blob --skip-comments --order-by-primary --skip-extended-insert macrotest'
}
counts(){
 docker exec "$1" sh -c 'MYSQL_PWD="$MARIADB_ROOT_PASSWORD" mariadb -uroot --skip-column-names macrotest -e "SELECT (SELECT COUNT(*) FROM artifact_version),(SELECT COUNT(*) FROM result_version),(SELECT COUNT(*) FROM unit_version),(SELECT COUNT(*) FROM file_object),(SELECT COUNT(*) FROM export_item)"'
}
backup "$SOURCE_DB" | docker exec -i "$target" sh -c 'MYSQL_PWD="$MARIADB_ROOT_PASSWORD" mariadb -uroot macrotest'
before=$(counts "$SOURCE_DB")
after=$(counts "$target")
echo "source artifacts results versions files items = $before"
echo "restored artifacts results versions files items = $after"
test "$before" = "$after"
for count in $after; do test "$count" -gt 0;done
test "$(backup "$SOURCE_DB" | sha256sum)" = "$(backup "$target" | sha256sum)"
echo 'T34 full dump matches'
