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
cp db/migrations/030_*.sql "$work/db/migrations/"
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
 await c.query("INSERT INTO import_batch(school_id,member_id,revision,snapshot) SELECT school_id,id,1,'[]' FROM school_member WHERE role='ADMIN'")
 })
}finally{await p.end()}
JS
bash ops/recovery.sh backup "$SOURCE_DB" macrotest "$work/p11"
bash ops/recovery.sh verify "$work/p11"
cp db/migrations/03[1-4]_*.sql "$work/db/migrations/"
node "$work/db/migrate.ts" --test
node --input-type=module <<'JS'
import {pool,withDB,rows,ready} from './src/lib/server/db.ts'
import {migrate} from './db/migrate.ts'
import {fractions} from './src/lib/design.ts'
import assert from 'node:assert/strict'
const p=pool(process.env,true)
try{
 await withDB(p,async c=>{
 const before=await rows(c,'SELECT * FROM class_member ORDER BY id')
 assert.ok(before.length>0)
 // Keep actual 034 data through the upgrade, including both live and completed P13 attempts.
 await assert.rejects(ready(c),/DB unavailable/)
 const [room]=await rows(c,`SELECT cm.school_id,cm.class_id,cm.member_id FROM class_member cm
 JOIN school_member m ON m.id=cm.member_id WHERE m.role='TEACHER' ORDER BY cm.id LIMIT 1`)
 const students=await rows(c,`SELECT m.id FROM school_member m JOIN class_member cm ON m.id=cm.member_id
 WHERE cm.class_id=? AND m.role='STUDENT' ORDER BY m.id LIMIT 2`,[room.class_id])
 assert.equal(students.length,2)
 for(const quiz of [false,true]){
 const [version]=await c.query('INSERT INTO unit_version(school_id,author_id,design) VALUES(?,?,?)',
 [room.school_id,room.member_id,JSON.stringify({...fractions(),quiz})])
 const people=Object.fromEntries(students.map(({id},i)=>[id,{quests:{},hints:{},
 quiz:quiz?{end:Date.now()+600000,answer:'1/2',...(i?{done:true,score:100}:{})}:undefined}]))
 const [run]=await c.query('INSERT INTO unit_run(school_id,version_id,class_id,due,state) VALUES(?,?,?,?,?)',
 [room.school_id,version.insertId,room.class_id,'2030-12-31',JSON.stringify({questions:[],people})])
 for(const {id} of students)await c.query('INSERT INTO run_enrollment(school_id,run_id,member_id) VALUES(?,?,?)',[room.school_id,run.insertId,id])
 }
 const snapshot=()=>rows(c,`SELECT r.id,r.revision,r.state,v.design,e.member_id FROM unit_run r JOIN unit_version v
 ON r.version_id=v.id JOIN run_enrollment e ON e.run_id=r.id ORDER BY r.id,e.member_id`)
 const previous=await snapshot()
 assert.equal(previous.length,4)
 })
}finally{await p.end()}
JS
cp db/migrations/035_*.sql "$work/db/migrations/"
node "$work/db/migrate.ts" --test
node --input-type=module <<'JS'
import {pool,withDB,rows,ready} from './src/lib/server/db.ts'
import {migrate} from './db/migrate.ts'
import assert from 'node:assert/strict'
const p=pool(process.env,true)
try{
 await withDB(p,async c=>{
 const before=await rows(c,'SELECT * FROM class_member ORDER BY id')
 const snapshot=()=>rows(c,`SELECT r.id,r.revision,r.state,v.design,e.member_id FROM unit_run r JOIN unit_version v
 ON r.version_id=v.id JOIN run_enrollment e ON e.run_id=r.id ORDER BY r.id,e.member_id`)
 const previous=await snapshot()
 assert.equal(previous.length,4)
 await assert.rejects(ready(c),/DB unavailable/)
 const enrollments=await rows(c,'SELECT id,school_id FROM run_enrollment ORDER BY id LIMIT 2')
 for(const [i,e] of enrollments.entries()){
 await c.query('INSERT INTO quiz_attempt(enrollment_id,school_id,started_ms,ends_ms,responses,closed_ms,grading,released_ms,revision) VALUES(?,?,?,?,?,?,?,?,?)',
 [e.id,e.school_id,1000,61000,'[1,true]',i?5000:null,i?'{"marks":[{"points":2},{"points":3}]}':null,i?5000:null,i?3:2])
 }
 const attempts=await rows(c,'SELECT * FROM quiz_attempt ORDER BY enrollment_id')
 assert.equal(await migrate(c),3)
 await ready(c)
 assert.equal((await rows(c,'SELECT id FROM import_batch WHERE created_at IS NOT NULL AND cleared_at IS NULL')).length,2)
 assert.equal(await migrate(c),0)
 assert.deepEqual(await rows(c,'SELECT * FROM class_member ORDER BY id'),before)
 assert.deepEqual(await snapshot(),previous)
 assert.deepEqual(await rows(c,'SELECT * FROM quiz_attempt ORDER BY enrollment_id'),attempts.map(r=>({...r,question_order:null})))
 assert.deepEqual(await rows(c,'SELECT * FROM quiz_decision'),[])
 assert.deepEqual(await rows(c,'SELECT * FROM question_bank'),[])
 console.log('P10 -> P11 -> P12/13 -> P14 -> P15 migration, existing assignments and repeat migration OK')
 })
}finally{await p.end()}
JS
