import { randomInt } from 'node:crypto'
import type { Paper } from '../design.ts'

type Position = { source: number; options?: number[] }
function indexes(size: number, shuffle: boolean, random: (n: number) => number) {
  const values = Array.from({ length: size }, (_, i) => i)
  if (shuffle)
    for (let i = size - 1; i > 0; i--) {
      const j = random(i + 1)
      ;[values[i], values[j]] = [values[j], values[i]]
    }
  return values
}
// Store only indices against the immutable unit version. No answer keys in the mapping.
export function selectOrder(paper: Paper, random: (n: number) => number = randomInt): Position[] {
  return indexes(paper.questions.length, !!paper.shuffle, random)
    .slice(0, paper.draw ?? paper.questions.length)
    .map((source) => {
      const q = paper.questions[source]
      return q.kind === 'choice' && paper.mixOptions
        ? { source, options: indexes(q.options.length, true, random) }
        : { source }
    })
}
export function positions(paper: Paper, order: string | null): Position[] {
  return order ? JSON.parse(order) : paper.questions.map((_, source) => ({ source }))
}
export function ordered(paper: Paper, order: string | null): Paper {
  if (!order) return paper
  return {
    ...paper,
    questions: positions(paper, order).map(({ source, options }) => {
      const q = paper.questions[source]
      return options && q.kind === 'choice'
        ? { ...q, options: options.map((i) => q.options[i]), key: options.indexOf(q.key) }
        : q
    }),
  }
}
