import { audit, requireThat, type Actor } from './access'
import { change, rows, type DB } from './db'
export async function monitor(c: DB, a: Actor, retry?: string) {
  requireThat(a.role === 'ADMIN')
  if (retry) {
    const changed = await change(
      c,
      `UPDATE worker_job SET status='READY',attempts=0,next_at=UTC_TIMESTAMP(3)
      WHERE school_id=? AND run_id=? AND status='DEAD'`,
      [a.school_id, retry],
    )
    requireThat(changed.affectedRows, 409, 'ไม่พบงานที่รอตรวจสอบ')
    await audit(c, a, 'WORKER_RETRY', retry)
  }
  const jobs = await rows(
    c,
    `SELECT run_id,status,attempts,failure,
    DATE_FORMAT(next_at,'%Y-%m-%d %H:%i:%s') next_at FROM worker_job
    WHERE school_id=? AND status IN ('RETRY','DEAD') ORDER BY status DESC,next_at,run_id LIMIT 50`,
    [a.school_id],
  )
  const [row] = await rows(
    c,
    `SELECT
CASE WHEN w.started_at IS NULL THEN 'UNKNOWN'
WHEN TIMESTAMPDIFF(SECOND,COALESCE(w.finished_at,w.progress_at),UTC_TIMESTAMP(3))>=120 THEN 'STALE'
WHEN w.finished_at IS NULL THEN 'RUNNING' WHEN w.failures>0 THEN 'FAILED' ELSE 'OK' END status,
DATE_FORMAT(w.succeeded_at,'%Y-%m-%d %H:%i:%s') success,
DATE_FORMAT(w.failed_at,'%Y-%m-%d %H:%i:%s') failure,
DATE_FORMAT(w.started_at,'%Y-%m-%d %H:%i:%s') started,
w.duration_ms,w.failures,w.pending,w.total,w.last_error,
(SELECT COUNT(*) FROM teacher_alert WHERE school_id=s.id AND resolved_at IS NULL) alerts
FROM school s LEFT JOIN worker_cycle w ON s.id=w.school_id WHERE s.id=?`,
    [a.school_id],
  )
  return { ...row, jobs, alerts: Number(row.alerts) }
}
