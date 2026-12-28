import { randomInt, randomUUID } from 'node:crypto'
import { z } from 'zod'
import { progress, owner, type ReviewView, prompts } from '../lesson'
import type { Context, Data } from './lesson'
import { change } from './db'
import { requireThat } from './access'
import { history } from './artifact'
function field(value: unknown, label: string, min = 1) {
  const result = z.string().trim().max(3000).safeParse(value)
  requireThat(
    result.success && [...new Intl.Segmenter('th').segment(result.data)].length >= min,
    422,
    label + ' อย่างน้อย ' + min + ' ตัวอักษร',
  )
  return result.data
}
export function reviews(ctx: Context, id: string): ReviewView {
  const { s, teacher } = ctx,
    p = s.people[id]
  const all = s.reviews ?? []
  return {
    tasks: all
      .filter((r) => r.reviewer === id)
      .map((r) => ({
        key: r.key,
        text: s.copies![r.version],
        feedback: r.feedback,
        version: teacher ? r.version : undefined,
      })),
    received: all.filter((r) => r.version === p?.submitted && r.feedback).map((r) => r.feedback!),
    approved: !!(p?.submitted && s.copies?.[p.submitted]),
  }
}
export async function review(ctx: Context, id: string, action: string, d: Data) {
  const { s, design, teacher, members, a, run, c } = ctx,
    p = s.people[id]
  const all = (s.reviews ??= [])
  const copies = (s.copies ??= {})
  if (action === 'assign') {
    requireThat(teacher)
    const candidates = members.filter((m) => s.people[m.id].presentation && !s.people[m.id].reflection)
    for (const m of candidates) {
      const student = s.people[m.id]
      const eligible = Object.keys(copies).filter(
        (v) => v !== student.submitted && !all.some((r) => r.version === v && r.reviewer === m.id),
      )
      const load = (v: string) => all.filter((r) => r.version === v).length
      let count = all.filter((r) => r.reviewer === m.id).length
      while (count < 2 && eligible.length) {
        const least = Math.min(...eligible.map(load))
        const choices = eligible.filter((v) => load(v) === least)
        const version = choices[randomInt(choices.length)]
        eligible.splice(eligible.indexOf(version), 1)
        all.push({ key: randomUUID(), reviewer: m.id, version })
        count++
      }
    }
    return
  }
  requireThat(p?.submitted && progress(p, s, design).phase === 'R')
  if (action === 'present') {
    requireThat(!teacher && !p.presentation)
    p.presentation = field(d.text, 'หลักฐานการนำเสนอ')
    return
  }
  requireThat(p.presentation)
  if (action === 'approve') {
    requireThat(teacher && !copies[p.submitted])
    const text = field(d.text, 'สำเนาปกปิดชื่อ')
    requireThat(
      d.checked === true &&
        !members.some((m) => text.includes(m.display_name) || text.includes(m.student_code)) &&
        !/@|https?:|\d{9}|\.(pdf|jpe?g|png)/i.test(text),
      422,
      'ตรวจชื่อ รหัส ลิงก์ และชื่อไฟล์ก่อนอนุมัติ',
    )
    copies[p.submitted] = text
    return
  }
  if (action === 'substitute') {
    requireThat(teacher)
    p.substitute = { teacher: a.id, reason: field(d.text, 'หลักฐานงานทดแทน') }
    return
  }
  requireThat(!teacher)
  const mine = all.filter((r) => r.reviewer === id)
  if (action === 'feedback') {
    const r = mine.find((r) => r.key === d.key)
    requireThat(r && !r.feedback && r.version !== p.submitted)
    const first = field(d.first, 'คำชมข้อ 1'),
      second = field(d.second, 'คำชมข้อ 2')
    requireThat(first !== second, 422, 'กรุณาเขียนคำชมข้อ 2 ที่แตกต่างกัน')
    r.feedback = {
      first,
      second,
      advice: field(d.advice, 'ข้อเสนอแนะ', 20),
      level: z.number().int().min(1).max(4).parse(d.level),
    }
    return
  }
  requireThat(
    action === 'reflect' && (p.substitute || mine.filter((r) => r.feedback).length >= 2),
    409,
    'ยังขาดรีวิวหรือการรับรองงานทดแทน',
  )
  const answers = prompts.map((label, i) => field(d['a' + i], label))
  const reason = field(d.reason, 'เหตุผลที่ปรับหรือคงงาน')
  let version = p.submitted
  if (d.revision) {
    const original = (await history(ctx, id)).find((w) => w.id === version)!
    version = String(
      (
        await change(
          c,
          "INSERT INTO artifact_version(school_id,run_id,member_id,owner_key,parent_id,file_id,body,summary,sources,status,reason) VALUES (?,?,?,?,?,?,?,?,?,'REVISED',?)",
          [
            a.school_id,
            run,
            id,
            owner(design, p, id),
            version,
            original.file_id,
            field(d.revision, 'ผลงานแก้ไข'),
            original.summary,
            original.sources,
            reason,
          ],
        )
      ).insertId,
    )
  }
  p.reflection = { answers, reason, version }
}
