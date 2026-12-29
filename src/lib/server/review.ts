import { error } from '@sveltejs/kit'
import { randomInt, randomUUID } from 'node:crypto'
import { z } from 'zod'
import { progress, owner, type ReviewView, prompts } from '../lesson'
import type { Context, Data } from './lesson'
import { change } from './db'
import { requireThat, audit } from './access'
import { history } from './artifact'
function invalid(field: string, message: string): never {
  const body = { field, message }
  error(422, body)
}
function field(value: unknown, label: string, min = 1, name = 'text') {
  const result = z.string().trim().max(3000).safeParse(value)
  if (!result.success || [...new Intl.Segmenter('th').segment(result.data)].length < min)
    invalid(name, label + ' ต้องมีอย่างน้อย ' + min + ' ตัวอักษร และไม่เกิน 3,000 ตัวอักษร')
  return result.data
}
function anonymous(text: string, members: Context['members'], name = 'text') {
  const normalize = (t: string) =>
    t
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[๐-๙]/g, (n) => String(n.charCodeAt(0) - 0xe50))
      .replace(/[\s\p{Cf}]/gu, '')
  const value = normalize(text)
  if (!(
    !members.some((m) =>
      [m.display_name, m.student_code].some((name) => name && value.includes(normalize(name))),
    ) &&
    !/@|https?:|www\.|[a-z0-9-]+\.(com|org|net|th|io)\b|\.(pdf|jpe?g|png|docx?|xlsx?|pptx?|gif|zip|webp)|(?:\d[()-]*){9}|(?:ชื่อเล่น|ไลน์ไอดี|เบอร์โทร)/iu.test(
      value,
    )
  ))
    invalid(name, 'ตรวจชื่อ รหัส ข้อมูลติดต่อ ลิงก์ และชื่อไฟล์อีกครั้ง')
}
export function reviews(ctx: Context, id: string): ReviewView {
  const { s, teacher } = ctx,
    p = s.people[id]
  const all = s.reviews ?? []
  return {
    copy: p?.submitted ? s.reviewCopies?.[p.submitted] : undefined,
    distributed: !!p?.submitted && all.some((r) => r.version === p.submitted),
    tasks: all
      .filter((r) => r.reviewer === id)
      .map((r) => ({
        key: r.key,
        text: s.copies![r.version],
        feedback: r.feedback,
        version: teacher ? r.version : undefined,
      })),
    received: all.filter((r) => r.version === p?.submitted && r.feedback).map((r) => r.feedback!),
    approved:
      !!p?.submitted &&
      (s.reviewCopies?.[p.submitted]?.status === 'APPROVED' ||
        all.some((r) => r.version === p.submitted)),
  }
}
export async function review(ctx: Context, id: string, action: string, d: Data) {
  const { s, design, teacher, members, a, run, c } = ctx,
    p = s.people[id]
  const all = (s.reviews ??= [])
  const copies = (s.copies ??= {})
  const drafts = (s.reviewCopies ??= {})
  if (action === 'assign') {
    requireThat(teacher)
    const candidates = members.filter((m) => s.people[m.id].presentation && !s.people[m.id].reflection)
    for (const m of candidates) {
      const student = s.people[m.id]
      const eligible = Object.keys(copies).filter(
        (v) =>
          drafts[v]?.status === 'APPROVED' &&
          drafts[v].text === copies[v] &&
          members.some((m) => s.people[m.id].submitted === v) &&
          v !== student.submitted &&
          !all.some((r) => r.version === v && r.reviewer === m.id),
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
  if (['submitCopy', 'returnCopy', 'approve'].includes(action)) {
    const version = p.submitted
    const current = drafts[version]
    requireThat(
      d.version === version && d.revision === (current?.revision ?? 0),
      412,
      'สำเนาเปลี่ยนแล้ว กรุณาตรวจฉบับล่าสุด',
    )
    requireThat(!all.some((r) => r.version === version), 409, 'แจกสำเนาแล้ว ไม่สามารถเปลี่ยนข้อความได้')
    const revision = (current?.revision ?? 0) + 1
    if (action === 'submitCopy') {
      requireThat(!teacher && d.checked === true, 422, 'ตรวจสำเนาก่อนส่ง')
      const text = field(d.text, 'สำเนาปกปิดชื่อ')
      anonymous(text, members)
      drafts[version] = { revision, status: 'PENDING', text }
      delete copies[version]
    } else {
      requireThat(teacher && current && current.status !== 'RETURNED', 409, 'รอผู้เรียนส่งสำเนาที่ตรวจแล้ว')
      if (action === 'returnCopy') {
        drafts[version] = {
          revision,
          status: 'RETURNED',
          text: current.text,
          note: field(d.note, 'คำแนะนำส่วนตัว', 1, 'note'),
        }
        delete copies[version]
      } else {
        requireThat(
          current.status === 'PENDING' && d.checked === true && d.text === current.text,
          422,
          'ตรวจและอนุมัติเฉพาะข้อความที่ผู้เรียนส่ง',
        )
        anonymous(current.text, members)
        drafts[version] = { ...current, revision, status: 'APPROVED' }
        copies[version] = current.text
      }
    }
    await audit(c, a, 'review.' + action, [run, version, revision].join('/'))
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
    const first = field(d.first, 'คำชมข้อ 1', 1, 'first'),
      second = field(d.second, 'คำชมข้อ 2', 1, 'second')
    if (first === second) invalid('second', 'กรุณาเขียนคำชมข้อ 2 ที่แตกต่างกัน')
    const advice = field(d.advice, 'ข้อเสนอแนะ', 20, 'advice')
    for (const [name, text] of Object.entries({ first, second, advice })) anonymous(text, members, name)
    r.feedback = {
      first,
      second,
      advice,
      level: z.number().int().min(1).max(4).parse(d.level),
    }
    return
  }
  requireThat(
    action === 'reflect' && (p.substitute || mine.filter((r) => r.feedback).length >= 2),
    409,
    'ยังขาดรีวิวหรือการรับรองงานทดแทน',
  )
  const answers = prompts.map((label, i) => field(d['a' + i], label, 1, 'a' + i))
  const reason = field(d.reason, 'เหตุผลที่ปรับหรือคงงาน', 1, 'reason')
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
