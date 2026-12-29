import { randomUUID } from 'node:crypto'
import { change, rows, transaction, type DB } from '../lib/server/db.ts'
import { checkRun } from './alerts.ts'

const limit = 5
async function fail(c: DB, school: string, run: string, token: string, reason: 'CHECK' | 'TIMEOUT') {
  await change(
    c,
    `UPDATE worker_job SET status=IF(attempts>=?,'DEAD','RETRY'),
    next_at=TIMESTAMPADD(SECOND,30*POW(2,attempts-1),UTC_TIMESTAMP(3)),
    failure=?,failed_at=UTC_TIMESTAMP(3),lease_until=NULL,lease_token=NULL
    WHERE school_id=? AND run_id=? AND lease_token=? AND status='LEASED'`,
    [limit, reason, school, run, token],
  )
}

// Claims commit before work starts. The school/run pair is the recurring business key.
export async function claim(c: DB, school: string, run: string) {
  return transaction(
    c,
    async (db) => {
      const [job] = await rows(
        db,
        `SELECT *,lease_until<=UTC_TIMESTAMP(3) expired,
      next_at<=UTC_TIMESTAMP(3) due FROM worker_job WHERE school_id=? AND run_id=? FOR UPDATE`,
        [school, run],
      )
      if (!job || job.status === 'DEAD') return null
      if (job.status === 'LEASED') {
        if (job.expired) await fail(db, school, run, job.lease_token, 'TIMEOUT')
        return null
      }
      if (!job.due) return null
      const token = randomUUID()
      await change(
        db,
        `UPDATE worker_job SET status='LEASED',attempts=attempts+1,lease_token=?,
      lease_until=UTC_TIMESTAMP(3)+INTERVAL 120 SECOND WHERE school_id=? AND run_id=?`,
        [token, school, run],
      )
      return token
    },
    1,
  )
}
export async function processJob(c: DB, school: string, run: string, check = checkRun) {
  const token = await claim(c, school, run)
  if (!token) return false
  try {
    await transaction(
      c,
      async (db) => {
        await rows(db, 'SELECT id FROM unit_run WHERE school_id=? AND id=? FOR UPDATE', [school, run])
        await check(db, run, new Date())
        // A late worker cannot commit effects after losing its lease.
        const done = await change(
          db,
          `UPDATE worker_job SET status='READY',attempts=0,lease_token=NULL,
        lease_until=NULL,succeeded_at=UTC_TIMESTAMP(3),next_at=UTC_TIMESTAMP(3)
        WHERE school_id=? AND run_id=? AND lease_token=? AND lease_until>UTC_TIMESTAMP(3)`,
          [school, run, token],
        )
        if (!done.affectedRows) throw Error('Lost lease')
      },
      0,
    )
    return true
  } catch {
    await fail(c, school, run, token, 'CHECK')
    return false
  }
}
