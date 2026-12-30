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
