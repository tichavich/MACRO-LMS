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
