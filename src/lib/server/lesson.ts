import { analytics } from './analytics'
import { decide } from './decisions'
import { due, expire } from './attempt'
import { examAction, examView } from './exam'
import { classroomDesign } from '../design'
import { randomBytes } from 'node:crypto'
import { outcome } from './outcome'
import { review, reviews } from './review'
import { artifact, history } from './artifact'
import { z } from 'zod'
import { rows, change, type DB } from './db'
import { requireThat, room, sha, type Actor } from './access'
import { identifier } from './studio'
import type { Design } from '../design'
import { progress, type Lesson, type Student } from '../lesson'
export type Data = Record<string, unknown>
export const line = z.string().trim().min(1).max(3000)
export const lengthTH = (s: string) => [...new Intl.Segmenter('th').segment(s)].length
export async function accessRun(c: DB, a: Actor, run: string, write = false) {
  const [r] = await rows(
    c,
    `SELECT r.*,v.design FROM unit_run r JOIN unit_version v ON v.id=r.version_id WHERE r.school_id=? AND r.id=? ` +
      (write ? 'FOR UPDATE' : ''),
    [a.school_id, run],
  )
  requireThat(r)
  const grant = await room(c, a, r.class_id)
  const teacher = a.role === 'TEACHER'
  const members = await rows<{ id: string; display_name: string; student_code: string }>(
    c,
    `SELECT m.id,m.display_name,m.student_code FROM run_enrollment e JOIN class_member cm ON e.member_id=cm.member_id JOIN school_member m ON m.id=cm.member_id WHERE e.run_id=? AND cm.class_id=? AND cm.active AND m.active ORDER BY m.id`,
    [run, r.class_id],
  )
  requireThat(teacher || (a.role === 'STUDENT' && members.some((m) => m.id === a.id)))
  const s: Lesson = r.state ? JSON.parse(r.state) : { questions: [], people: {} }
  for (const m of members) s.people[m.id] ??= { quests: {}, hints: {} }
  const design: Design = JSON.parse(r.design)
  return { c, a, run, r, grant, teacher, members, s, design }
}
export type Context = Awaited<ReturnType<typeof accessRun>>
export async function lesson(c: DB, a: Actor, d: Data, key: string | null) {
  const action = z.string().max(40).parse(d.action)
  let ctx = await accessRun(c, a, identifier.parse(d.run), action !== 'view')
  const now = Date.now()
  const locked = action === 'view' && !!ctx.design.paper && due(ctx.s, now)
  if (locked) {
    ctx = await accessRun(c, a, ctx.run, true)
    if (await expire(c, ctx.run, ctx.s, ctx.design.paper!, now))
      ctx.r.revision = Number(ctx.r.revision) + 1
  }
  const { run, r, teacher, members, s, design } = ctx
  if (d.member !== undefined) requireThat(d.member === a.id)
  const id = teacher ? (d.student ? identifier.parse(d.student) : members[0]?.id) : a.id
  requireThat((teacher && !id) || members.some((m) => m.id === id))
  const p: Student = s.people[id] ?? { quests: {}, hints: {} }
  const state = progress(p, s, design)
  if (action === 'draftKey') {
    requireThat(!teacher && a.id === d.member && state.phase === 'C' && !p.submitted)
    await change(
      c,
      'UPDATE run_enrollment SET draft_key=? WHERE run_id=? AND member_id=? AND draft_key IS NULL',
      [randomBytes(32), run, a.id],
    )
    const [row] = await rows(c, 'SELECT draft_key FROM run_enrollment WHERE run_id=? AND member_id=?', [
      run,
      a.id,
    ])
    return { key: row.draft_key.toString('base64') }
  }
  if (action === 'view') {
    const roster = teacher
      ? members.map((m) => ({ ...m, phase: progress(s.people[m.id], s, design).phase }))
      : undefined
    const questions = s.questions.map((q) => ({
      text: q.text,
      mine: q.author === a.id,
      liked: q.likes.includes(a.id),
      likes: q.likes.length,
    }))
    const topics = s.topics?.map((text, i) => ({
      text,
      votes: Object.values(s.people).filter((x) => x.vote === i).length,
    }))
    const peers = p.team
      ? members
          .filter((m) => s.people[m.id].team === p.team)
          .map((m) => ({
            name: m.display_name,
            role: s.people[m.id].role,
            percent: progress(s.people[m.id], s, design).percent,
          }))
      : []
    const { vote, ...details } = p
    return {
      design: classroomDesign(design),
      analytics: teacher && design.paper ? await analytics(ctx, design.paper, locked) : undefined,
      exam:
        design.paper && id && (p.quiz || (!teacher && state.phase === 'A2' && state.percent === 100))
          ? await examView(ctx, id, design.paper, locked)
          : undefined,
      revision: r.revision,
      receipts: p.result
        ? await rows(
            c,
            'SELECT i.item_code,i.score,i.status FROM export_item i JOIN result_version v ON v.id=i.result_id WHERE v.run_id=? AND v.member_id=? AND v.version=?',
            [run, id, p.result.version],
          )
        : [],
      works: await history(ctx, id),
      review: reviews(ctx, id),
      teacher,
      id,
      roster,
      peers,
      questions,
      topics,
      closed: s.closed,
      mapping: s.mapping,
      p: { ...details, vote: teacher ? undefined : vote },
      ...state,
    }
  }
  const event = z
    .string()
    .regex(/^[\w-]{8,80}$/)
    .parse(key)
  const digest = sha(JSON.stringify(d))
  const [prev] = await rows(
    c,
    'SELECT digest,result FROM learning_event WHERE run_id=? AND member_id=? AND event_key=? FOR UPDATE',
    [run, a.id, event],
  )
  if (prev) {
    requireThat(digest.equals(prev.digest), 409, 'ใช้รหัสคำขอซ้ำ')
    return JSON.parse(prev.result)
  }
  const q = () => z.number().int().min(1).max(5).parse(d.q)
  const index = () => z.number().int().nonnegative().parse(d.index)
  const note = () => line.parse(d.text)
  const result: Data = { ok: true, revision: Number(r.revision) + 1 }
  if (
    [
      'grant',
      'cancel',
      'resolve',
      'markQuiz',
      'releaseQuiz',
      'grade',
      'assess',
      'approve',
      'returnCopy',
      'assign',
      'substitute',
      'topics',
      'close',
      'map',
      'diagnose',
      'makeup',
      'team',
    ].includes(action)
  )
    requireThat(teacher)
  else requireThat(!teacher)
  switch (action) {
    case 'read':
      p.read = true
      break
    case 'question': {
      requireThat(
        !s.topics && p.read && s.questions.filter((x) => x.author === id).length < 3,
        409,
        'ปิดรับคำถามหรือครบโควตา',
      )
      const text = note()
      requireThat(lengthTH(text) >= 10, 422, 'คำถามอย่างน้อย 10 ตัวอักษร')
      s.questions.push({ author: id, text, likes: [] })
      break
    }
    case 'like': {
      const item = s.questions[index()]
      requireThat(item && !s.closed)
      if (!item.likes.includes(id)) item.likes.push(id)
      break
    }
    case 'topics': {
      requireThat(!s.topics && s.questions.length)
      const topics = z.array(line).length(3).parse(d.topics)
      requireThat(new Set(topics).size === 3, 422, 'หัวข้อต้องไม่ซ้ำ')
      s.topics = topics
      break
    }
    case 'vote': {
      const i = index()
      requireThat(
        s.topics?.[i] && !s.closed && p.vote === undefined && s.questions.some((q) => q.author === id),
        409,
        'ยังโหวตไม่ได้หรือปิดโหวตแล้ว',
      )
      p.vote = i
      break
    }
    case 'close':
      requireThat(s.topics && !s.closed)
      s.closed = true
      break
    case 'map':
      requireThat(s.closed && !s.mapping)
      s.mapping = z.array(z.number().int().min(0).max(2)).length(5).parse(d.mapping)
      break
    case 'kw':
      requireThat(!p.diagnosis)
      p.k = line.parse(d.k)
      p.w = line.parse(d.w)
      break
    case 'makeup':
      requireThat(id && s.closed)
      p.makeup = note()
      break
    case 'diagnose':
      requireThat(id && state.phase === 'A1' && !p.diagnosis, 409, 'รอหลักฐาน M')
      p.diagnosis = {
        score: z.number().min(0).max(100).nullable().parse(d.score),
        evidence: note(),
        teacher: a.id,
      }
      break
    case 'team':
      requireThat(id && !p.team)
      requireThat(!Object.values(s.people).some((x) => x.team === String(d.team).trim() && x.submitted))
      p.team = z.string().trim().min(1).max(50).parse(d.team)
      p.role = note()
      break
    case 'hint':
    case 'quest': {
      const i = q()
      requireThat(state.phase === 'A2' && design.activities[i + 3].paths.includes(state.level))
      if (action === 'hint') {
        const n = z.number().int().min(1).max(3).parse(d.level)
        requireThat(n <= (design.content?.quests[i - 1].hints.length ?? 3))
        requireThat(n <= (p.hints[i] ?? 0) + 1)
        p.hints[i] = Math.max(p.hints[i] ?? 0, n)
      } else {
        requireThat(!p.quests[i])
        p.quests[i] = note()
      }
      break
    }
    case 'grant':
    case 'cancel':
    case 'resolve':
    case 'incident':
    case 'retake':
      await decide(ctx, id, action, d)
      break
    case 'markQuiz':
    case 'releaseQuiz':
      requireThat(d.student === id)
      await examAction(ctx, id, action, d)
      break
    case 'start':
    case 'answer':
    case 'finish': {
      if (design.paper) {
        requireThat(
          state.percent === 100 && (state.phase === 'A2' || (p.quiz?.round && action !== 'start')),
          409,
          'ตรวจสถานะการสอบ',
        )
        await examAction(ctx, id, action, d)
        break
      }
      requireThat(!design.content && design.quiz && state.percent === 100 && state.phase === 'A2')
      p.quiz ??= { end: Date.now() + 600000, answer: '' }
      requireThat(!p.quiz.done)
      if (action === 'answer') {
        requireThat(Date.now() < p.quiz.end)
        p.quiz.answer = note()
      }
      if (action === 'finish') {
        p.quiz.done = true
        p.quiz.score = p.quiz.answer === '1/2' ? 100 : 0
      }
      break
    }
    case 'evidence':
    case 'grade':
    case 'assess':
      Object.assign(result, await outcome(ctx, id, action, d))
      break
    case 'present':
    case 'submitCopy':
    case 'returnCopy':
    case 'approve':
    case 'assign':
    case 'feedback':
    case 'substitute':
    case 'reflect':
      await review(ctx, id, action, d)
      break
    case 'L':
    case 'draft':
    case 'submit':
    case 'restore':
      Object.assign(result, await artifact(ctx, action, d))
      break
    default:
      requireThat(false, 403, 'ยังทำกิจกรรมนี้ไม่ได้')
  }
  await change(c, 'UPDATE unit_run SET state=?,revision=revision+1 WHERE id=?', [JSON.stringify(s), run])
  await change(
    c,
    'INSERT INTO learning_event(school_id,run_id,member_id,event_key,action,digest,result) VALUES (?,?,?,?,?,?,?)',
    [a.school_id, run, a.id, event, action, digest, JSON.stringify(result)],
  )
  return result
}
