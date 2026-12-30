import type { Student, ReviewView, progress } from '../lesson'
import type { Design } from '../design'

export type Phase = ReturnType<typeof progress>['phase']
export const states = {
  ACTIVE: 'กำลังเรียน',
  TEACHER: 'รอครู',
  PEERS: 'รอกิจกรรมเพื่อน',
  RETURNED: 'แก้ไขงาน',
  DONE: 'เรียนจบแล้ว',
}
export type Status = keyof typeof states
export type Overview = { subject: string; title: string; due: string; phase: Phase; status: Status }
export type MyUnit = Overview & {
  run: string
  room: string
  term: string
  next: string
  questPercent: number | null
}

type Input = {
  p: Student
  phase: Phase
  design: Design
  missing: number[]
  elective: number
  asked: boolean
  voting: boolean
  closed: boolean
  review: Pick<ReviewView, 'approved' | 'copy'> & { tasks: { feedback?: unknown }[] }
}
export function guidance({ p, phase, design, missing, elective, asked, voting, closed, review }: Input) {
  function step(next: string, status: Status = 'ACTIVE', target = '') {
    return { next, status, target }
  }
  switch (phase) {
    case 'M':
      if (!p.read) return step('อ่านสถานการณ์เริ่มต้น', 'ACTIVE', '#read')
      if (!asked && !voting && !p.makeup) return step('ตั้งคำถามบนกระดาน', 'ACTIVE', 'textarea')
      if (!p.k || !p.w) return step('บันทึกสิ่งที่รู้และอยากรู้', 'ACTIVE', 'input[name=k]')
      if (closed || (!asked && voting)) return step('ติดต่อครูเพื่อทำกิจกรรมทดแทน', 'TEACHER')
      return voting ? step('เลือกหัวข้อที่อยากเรียน', 'ACTIVE', '[data-vote]') : step('รอครูเปิดโหวต', 'TEACHER')
    case 'A1':
      return step('รอครูตรวจ K/W และยืนยันโจทย์', 'TEACHER')
    case 'A2':
      if (missing.length)
        return step('ทำภารกิจ Q' + missing[0], 'ACTIVE', '#q' + missing[0] + ' textarea')
      if (elective) return step('เลือกทำอีก ' + elective + ' ภารกิจ', 'ACTIVE', 'section textarea')
      if (design.quiz && !p.quiz?.done && !p.quiz?.round)
        return step('ทำแบบทดสอบ', 'ACTIVE', '#quiz button:enabled, #quiz textarea, #quiz input')
      return step('รอครูจัดกลุ่ม', 'TEACHER')
    case 'C':
      return step(p.submitted ? 'บันทึกสิ่งที่ได้เรียนรู้' : 'สร้างผลงานของคุณ', 'ACTIVE', 'textarea')
    case 'R':
      if (!p.presentation) return step('บันทึกการนำเสนอ', 'ACTIVE', 'textarea')
      if (p.substitute || review.tasks.filter((t) => t.feedback).length >= 2)
        return step('เขียนบันทึกสะท้อนคิด', 'ACTIVE', '#revision')
      if (review.copy?.status === 'RETURNED') return step('แก้ไขสำเนาตามคำแนะนำ', 'RETURNED', 'textarea')
      if (review.tasks.some((t) => !t.feedback)) return step('รีวิวงานที่ได้รับ', 'ACTIVE', 'select')
      if (review.approved) return step('รอรับงานเพื่อนหรือให้ครูรับรองงานทดแทน', 'PEERS')
      if (review.copy?.status === 'PENDING') return step('รอครูตรวจสำเนา', 'TEACHER')
      return step('เตรียมสำเนาที่ปกปิดชื่อ', 'ACTIVE', 'textarea')
    case 'O': {
      const parts = ['O1', 'O2']
      const last = parts.map((part) => p.evidence?.findLast((e) => e.part === part)?.status)
      const redo = last.indexOf('RETURNED')
      if (redo >= 0)
        return step('แก้ไขหลักฐาน ' + parts[redo], 'RETURNED', '#' + parts[redo] + ' :is(input,textarea)')
      if (last.includes(undefined))
        return step(
          'ส่งหลักฐาน ' + parts[last.indexOf(undefined)],
          'ACTIVE',
          '#' + parts[last.indexOf(undefined)] + ' :is(input,textarea)',
        )
      return step(last.includes('WAITING') ? 'รอครูตรวจหลักฐาน' : 'รอครูรับรองผล', 'TEACHER')
    }
    case 'DONE':
      return step('ครูรับรองผลแล้ว', 'DONE', '#results')
  }
}
