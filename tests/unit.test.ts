import { test, expect } from 'vitest'
import { target } from '../src/lib/server/db'
test('isolated tests', () =>
  expect(() => target({ DB_NAME: 'test', TEST_DB_NAME: 'test', DB_HOST: 'localhost' }, true)).toThrow())
import { fractions, validate } from '../src/lib/design'
test('T18 coverage, cycles, unreachable quota, nonblocking time', () => {
  const d = fractions()
  d.activities[1].minutes++
  expect(validate(d).warnings).toHaveLength(1)
  expect(validate(d).errors).toHaveLength(0)
  d.activities[13].covers.pop()
  d.activities[0].after = 2
  d.activities[7].paths = ['CORE']
  d.quota = 2
  expect(validate(d).errors).toHaveLength(4)
})
import { level } from '../src/lib/lesson'
test('T21 diagnostic thresholds', () =>
  expect([49.99, 50, 79.99, 80, null, undefined].map(level)).toEqual([
    'REMEDIAL',
    'CORE',
    'CORE',
    'ENRICHMENT',
    'CORE',
    'A1',
  ]))
import { calculate, scale, weighted } from '../src/lib/score'
test('T08 T29 exact scores, null, zero, peer fallback', () => {
  expect(weighted([0], [100])?.toString()).toBe('0')
  expect(weighted([null], [100])).toBeNull()
  expect(() => weighted([10], [99])).toThrow()
  expect(() => scale('90', 0)).toThrow()
  expect(scale('92', 20)).toEqual('18.40')
  expect(scale('12.345', 100)).toBe('12.35')
  const g = { stages: [80, 84, 90, 85], rubric: [90, 90, 90], impact: 95, peer: true, previous: 0 }
  const d = fractions()
  const result = calculate(g, d.weights, [30, 40, 30], [10])
  expect(result).toMatchObject({ o: '92', development: '86.80' })
  expect(result.peerReason).toContain('100%')
  expect(calculate(g, d.weights, [30, 40, 30], [80, 100]).development).toBe('86.80')
})
import { actionable } from '../src/worker/alerts'
test('T33 no reminders waiting for instructor or peer', () => {
  const d = fractions()
  const p = { quests: {}, hints: {}, read: true, k: 'k', w: 'w', vote: 0 }
  const s = { questions: [], people: { '1': p } }
  expect(actionable('1', p, s, d)).toBe(false)
  expect(
    actionable(
      '1',
      {
        ...p,
        diagnosis: { teacher: '1', score: null, evidence: 'kw' },
        quests: { 1: 'a', 2: 'b', 3: 'c', 4: 'd' },
        submitted: '1',
        learned: 'yes',
        presentation: 'done',
      },
      { ...s, mapping: [0, 1, 2, 1, 0] },
      d,
    ),
  ).toBe(false)
})

import { guidance } from '../src/lib/learning/summary'
import { dueDate, stage } from '../src/lib/learning/stages'
test('P13 Thai calendar, phase labels and next task when quests alone are complete', () => {
  expect(dueDate('2028-02-29')).toBe('29 ก.พ. 2571')
  expect((['A1', 'A2', 'DONE'] as const).map(stage)).toEqual(['A', 'A', 'O'])
  const state: Parameters<typeof guidance>[0] = {
    p: { quests: {}, hints: {} },
    phase: 'A2',
    design: { ...fractions(), quiz: true, group: true },
    asked: true,
    voting: true,
    closed: true,
    missing: [],
    elective: 0,
    review: { approved: false, tasks: [] },
  }
  expect(guidance(state).next).toBe('ทำแบบทดสอบ')
  state.design.quiz = false
  expect(guidance(state).status).toBe('TEACHER')
  state.elective = 1
  expect(guidance(state).status).toBe('ACTIVE')
})
