#!/usr/bin/env bash
# Run inside tests/database.sh against a fresh test database only.
set -euo pipefail
: "${SOURCE_DB:?missing test container}" "${SOURCE_VERSION:?missing test version}"
work=$(mktemp -d)
trap 'find "$work" -depth -delete' EXIT
mkdir -p "$work/db/migrations" "$work/src/lib/server"
ln -s "$PWD/node_modules" "$work/node_modules"
cp db/migrate.ts "$work/db/"
cp src/lib/server/db.ts "$work/src/lib/server/"
cp db/migrations/0[0-2][0-9]_*.sql "$work/db/migrations/"
node "$work/db/migrate.ts" --test
node --input-type=module <<'JS'
import {pool,withDB,ready} from './src/lib/server/db.ts'
import {seed} from './db/seed.ts'
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
const p=pool(process.env,true)
try{
 await withDB(p,async c=>{
 await assert.rejects(ready(c),/DB unavailable/)
 await seed(c,randomUUID(),'upgrade')
 })
}finally{await p.end()}
JS
bash ops/recovery.sh backup "$SOURCE_DB" macrotest "$work/p10"
bash ops/recovery.sh verify "$work/p10"
node --input-type=module <<'JS'
import {pool,withDB,rows,ready} from './src/lib/server/db.ts'
import {migrate} from './db/migrate.ts'
import assert from 'node:assert/strict'
const p=pool(process.env,true)
try{
 await withDB(p,async c=>{
 const before=await rows(c,'SELECT * FROM class_member ORDER BY id')
 assert.ok(before.length>0)
 assert.equal(await migrate(c),5)
 await ready(c)
 assert.equal(await migrate(c),0)
 assert.deepEqual(await rows(c,'SELECT * FROM class_member ORDER BY id'),before)
 console.log('P10 -> P12 migration, existing assignments and repeat migration OK')
 })
}finally{await p.end()}
JS
