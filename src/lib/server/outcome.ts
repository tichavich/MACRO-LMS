import { z } from 'zod'
import { calculate, grading } from '../score'
import { requireThat, audit } from './access'
import { change } from './db'
import type { Context, Data } from './lesson'
import { reviews } from './review'
const text = z.string().trim().min(1).max(3000)
export async function outcome(ctx: Context, id: string, action: string, d: Data) {
  const { s, design, a, c, grant, run } = ctx,
    p = s.people[id]
  requireThat(p?.reflection)
  const evidence = (p.evidence ??= [])
  const version = p.reflection.version
  if (action === 'grade') {
    requireThat(
      grant.can_confirm &&
        ['O1', 'O2'].every((part) => evidence.findLast((e) => e.part === part)?.status === 'PASSED'),
      409,
      'ยังรับรองไม่ได้ ตรวจสิทธิ์และหลักฐาน O1 กับ O2',
    )
    const g = grading.parse(d)
    requireThat((p.result?.version ?? 0) === g.previous, 412, 'ผลเปลี่ยนแล้ว กรุณาตรวจใหม่')
    requireThat(!g.previous || g.reason, 422, 'กรุณาระบุเหตุผลแก้ผล')
    const peers = reviews(ctx, id).received.map((f) => f.level * 25)
    const result = {
      ...calculate(
        g,
        design.weights,
        design.indicators.map((i) => i.weight),
        peers,
      ),
      version: g.previous + 1,
    }
    const snapshot = { formula: 1, result, peers, grading: g, evidence }
    await change(
      c,
      'INSERT INTO result_version(school_id,run_id,member_id,teacher_id,artifact_id,version,snapshot,reason) VALUES (?,?,?,?,?,?,?,?)',
      [a.school_id, run, id, a.id, version, result.version, JSON.stringify(snapshot), g.reason ?? null],
    )
    p.result = result
    await audit(c, a, action, run + '/' + id + '/' + result.version)
    return { result }
  }
  requireThat(!p.result)
  const part = z.enum(['O1', 'O2']).parse(d.part)
  const last = evidence.findLast((e) => e.part === part)
  if (action === 'assess') {
    requireThat(last?.status === 'WAITING', 409, 'ไม่มีงานรอตรวจ')
    last.status = z.enum(['PASSED', 'RETURNED']).parse(d.status)
    last.note = text.parse(d.note)
    last.teacher = a.id
  } else {
    requireThat(!last || last.status === 'RETURNED', 409, 'ส่งส่วนนี้แล้ว')
    const log =
      part === 'O2'
        ? { context: text.parse(d.context), target: text.parse(d.target), plan: text.parse(d.plan) }
        : {}
    evidence.push({ part, version, text: text.parse(d.text), status: 'WAITING', ...log })
  }
  return {}
}
