import { rows, change, type DB } from '../lib/server/db.ts'
import { processJob } from './queue.ts'
import { checkRun } from './alerts.ts'

// A failed class must not block the remaining classes or other schools.
export async function schoolCycle(c: DB, school: string, check = checkRun) {
  const start = performance.now()
  await change(
    c,
    `INSERT INTO worker_job(school_id,run_id)
  SELECT school_id,id FROM unit_run WHERE school_id=? ON DUPLICATE KEY UPDATE run_id=VALUES(run_id)`,
    [school],
  )
  const runs = await rows(c, 'SELECT id FROM unit_run WHERE school_id=? ORDER BY id', [school])
  await change(
    c,
    `INSERT INTO worker_cycle (school_id,started_at,total,pending)
VALUES (?,UTC_TIMESTAMP(3),?,?) ON DUPLICATE KEY UPDATE started_at=VALUES(started_at),
finished_at=NULL,total=VALUES(total),pending=VALUES(pending),failures=0,duration_ms=NULL`,
    [school, runs.length, runs.length],
  )
  let failed = 0,
    code: string | null = null
  for (const { id } of runs) {
    if (!(await processJob(c, school, id, check))) {
      failed++
      code = 'ALERTS'
    }
    await change(c, 'UPDATE worker_cycle SET pending=pending-1 WHERE school_id=?', [school])
  }
  try {
    await change(
      c,
      `DELETE FROM file_object WHERE school_id=? AND created_at<UTC_TIMESTAMP()-INTERVAL 1 DAY AND NOT EXISTS(SELECT 1 FROM artifact_version WHERE file_id=file_object.id)`,
      [school],
    )
  } catch {
    code = 'CLEANUP'
    failed++
  }
  await change(
    c,
    `UPDATE worker_cycle SET finished_at=UTC_TIMESTAMP(3),duration_ms=?,failures=?,
succeeded_at=IF(?=0,UTC_TIMESTAMP(3),succeeded_at),failed_at=IF(?>0,UTC_TIMESTAMP(3),failed_at),
last_error=COALESCE(?,last_error) WHERE school_id=?`,
    [Math.round(performance.now() - start), failed, failed, failed, code, school],
  )
  return failed === 0
}
export async function cycle(c: DB) {
  // Serialize manual runs with a daemon using the same database.
  const [row] = await rows(c, "SELECT GET_LOCK(CONCAT('worker:',DATABASE()),0) acquired")
  if (!row.acquired) throw Error('Worker already running')
  try {
    let ok = true
    await c.query('DELETE FROM login_attempt WHERE created_at<UTC_TIMESTAMP()-INTERVAL 1 DAY')
    for (const { id } of await rows(c, 'SELECT id FROM school ORDER BY id')) {
      try {
        if (!(await schoolCycle(c, id))) ok = false
      } catch {
        ok = false
      }
    }
    return ok
  } finally {
    await c.query("SELECT RELEASE_LOCK(CONCAT('worker:',DATABASE()))")
  }
}
