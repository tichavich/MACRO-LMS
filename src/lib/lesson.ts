import type { Design } from './design'
export type Student = {
  evidence?: Evidence[]
  result?: Result
  presentation?: string
  substitute?: { teacher: string; reason: string }
  reflection?: { answers: string[]; reason: string; version: string }
  learned?: string
  submitted?: string
  read?: boolean
  k?: string
  w?: string
  vote?: number
  makeup?: string
  diagnosis?: { score: number | null; evidence: string; teacher: string }
  team?: string
  role?: string
  quests: Record<number, string>
  hints: Record<number, number>
  quiz?: { round?: number; end: number; answer: string; done?: boolean; score?: number }
}
export type ReviewCopy = {
  revision: number
  status: 'PENDING' | 'RETURNED' | 'APPROVED'
  text: string
  note?: string
}
export type Lesson = {
  reviewCopies?: Record<string, ReviewCopy>
  copies?: Record<string, string>
  reviews?: Review[]
  people: Record<string, Student>
  questions: { author: string; text: string; likes: string[] }[]
  topics?: string[]
  closed?: boolean
  mapping?: number[]
}
export function level(score: number | null | undefined) {
  return score === undefined
    ? 'A1'
    : score === null
      ? 'CORE'
      : score < 50
        ? 'REMEDIAL'
        : score < 80
          ? 'CORE'
          : 'ENRICHMENT'
}
export function progress(p: Student, s: Lesson, d: Design) {
  const m = p.read && p.k && p.w && (p.makeup || p.vote !== undefined)
  const missing = [1, 2, 3].filter((i) => !p.quests[i])
  const elective = Math.max(0, d.quota - [4, 5].filter((i) => p.quests[i]).length)
  const percent = Math.round(100 * (1 - (missing.length + elective) / (3 + d.quota)))
  const phase: 'M' | 'A1' | 'A2' | 'C' | 'R' | 'O' | 'DONE' = !m
    ? 'M'
    : !p.diagnosis || !s.mapping
      ? 'A1'
      : percent < 100 || (d.quiz && !p.quiz?.done && !p.quiz?.round) || (d.group && !p.team)
        ? 'A2'
        : p.learned && p.submitted
          ? p.reflection
            ? p.result
              ? 'DONE'
              : 'O'
            : 'R'
          : 'C'
  return { phase, percent, missing, elective, level: level(p.diagnosis?.score) }
}
export type Work = {
  id: string
  body: string
  summary: string
  sources: string
  status: string
  file_id: string | null
  parent_id: string | null
  reason?: string
}
export function owner(d: Design, p: Student, id: string) {
  return d.group ? 'team:' + p.team : 'person:' + id
}
export type Feedback = { first: string; second: string; advice: string; level: number }
export type Review = { key: string; reviewer: string; version: string; feedback?: Feedback }
export type ReviewView = {
  copy?: ReviewCopy
  distributed: boolean
  tasks: { key: string; text: string; feedback?: Feedback; version?: string }[]
  received: Feedback[]
  approved: boolean
}
export const prompts = ['เรียนรู้อะไร', 'ทำอะไรได้ดี', 'ยังติดขัดอะไร', 'ครั้งหน้าจะทำอย่างไร']
export type Evidence = {
  part: 'O1' | 'O2'
  text: string
  context?: string
  plan?: string
  target?: string
  version: string
  status: 'WAITING' | 'PASSED' | 'RETURNED'
  note?: string
  teacher?: string
}
export type Result = {
  version: number
  o1: string
  o2: string
  o: string
  development: string
  peerReason: string
}
