import type { PublicQuestion } from './design'
export type Answer = string | number | boolean | null
export type Mark = { points: number; feedback?: string }
export type Exam = {
  round?: number
  canDecide?: boolean
  decisions?: Decision[]
  canRetake?: boolean
  incident?: boolean
  minutes: number
  count: number
  maximum: number
  status: 'ready' | 'active' | 'pending' | 'graded' | 'released'
  now: number
  end?: number
  expired?: boolean
  revision?: number
  questions?: PublicQuestion[]
  answers?: Answer[]
  marks?: (Mark | null)[]
  keys?: Answer[]
  rubrics?: (string | null)[]
  total?: number
}
export type DecisionKind = 'incident' | 'resolve' | 'grant' | 'cancel' | 'retake'
export type Decision = {
  round: number
  kind: DecisionKind
  time: number
  reason?: string
  actor?: string
  previous?: {
    total: number
    closed: number
    questions: PublicQuestion[]
    answers: Answer[]
    marks: Mark[]
  }
}
export type ExamSummary = {
  maximum: number
  average: number | null
  checked: number
  expired: number
  people: {
    id: string
    name: string
    code: string
    status: Exam['status']
    round: number
    incident: boolean
    canRetake: boolean
    score: number | null
  }[]
  questions: {
    prompt: string
    seen: number
    blank: number
    checked: number
    points: number
    maximum: number
    choices: { title: string; count: number }[]
  }[]
}
