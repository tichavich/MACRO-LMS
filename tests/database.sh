#!/bin/bash
set -eu
version="$1"
shift
export MARIADB_ROOT_PASSWORD="$(openssl rand -hex 24)" MARIADB_PASSWORD="$(openssl rand -hex 24)"
db=$(docker run -d --rm -p 127.0.0.1::3306 -e MARIADB_ROOT_PASSWORD -e MARIADB_PASSWORD -e MARIADB_USER=macrodev -e MARIADB_DATABASE=macrotest "mariadb:$version" --character-set-server=utf8mb4 --collation-server=utf8mb4_unicode_520_ci)
trap 'docker stop "$db" >/dev/null' EXIT
export SOURCE_DB="$db" SOURCE_VERSION="$version"
export DB_HOST=127.0.0.1 DB_USER=macrodev DB_NAME=macrodev TEST_DB_NAME=macrotest DB_PASSWORD="$MARIADB_PASSWORD"
export DB_PORT="$(docker port "$db" 3306/tcp | cut -d: -f2)"
for i in {1..60};do
 if docker exec "$db" healthcheck.sh --connect --innodb_initialized >/dev/null 2>&1;then
 "$@"
 exit
 fi
 sleep 1
done
exit 1
