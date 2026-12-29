import { requireThat, type Actor } from './access'
import { rows, type DB } from './db'
export async function monitor(c: DB, a: Actor) {
  requireThat(a.role === 'ADMIN')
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
  return { ...row, alerts: Number(row.alerts) }
}
