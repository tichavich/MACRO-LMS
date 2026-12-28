import { test, expect } from 'vitest'
import { target } from '../src/lib/server/db'
test('isolated tests', () =>
  expect(() => target({ DB_NAME: 'test', TEST_DB_NAME: 'test', DB_HOST: 'localhost' }, true)).toThrow())
