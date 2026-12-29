import {
  createPool,
  type PoolConnection,
  type RowDataPacket,
  type ResultSetHeader,
} from 'mysql2/promise'
export type DB = PoolConnection
type Env = Record<string, string | undefined>
export const collation = 'utf8mb4_unicode_520_ci'
export function target(env: Env, test = false) {
  const name = test ? env.TEST_DB_NAME : env.DB_NAME
  if (!name || !/^\w+$/.test(name)) throw Error('Invalid database')
  if (
    test &&
    (!env.DB_NAME ||
      env.DB_NAME.toLowerCase() === name.toLowerCase() ||
      !/test$/i.test(name) ||
      !['127.0.0.1', 'localhost'].includes(env.DB_HOST ?? '') ||
      env.NODE_ENV === 'production')
  )
    throw Error('Unsafe test database')
  return name
}
export function pool(env: Env, test = false) {
  const database = target(env, test)
  const limit = Number(env.DB_POOL_LIMIT ?? 5)
  if (!env.DB_HOST || !env.DB_USER || !env.DB_PASSWORD || !Number.isInteger(limit) || limit < 2)
    throw Error('Invalid DB settings')
  return createPool({
    database,
    host: env.DB_HOST,
    port: Number(env.DB_PORT ?? 3306),
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    connectionLimit: limit,
    charset: collation,
    timezone: 'Z',
    bigNumberStrings: true,
    supportBigNumbers: true,
    jsonStrings: true,
    connectTimeout: 3500,
    queueLimit: 128,
  })
}
export async function rows<T extends object = RowDataPacket>(c: DB, sql: string, args: unknown[] = []) {
  return (await c.query<RowDataPacket[]>(sql, args))[0] as T[]
}
export async function change(c: DB, sql: string, args: unknown[] = []) {
  return (await c.query<ResultSetHeader>(sql, args))[0]
}
export async function withDB<T>(p: ReturnType<typeof pool>, fn: (c: DB) => Promise<T>) {
  const c = await p.getConnection()
  try {
    await c.query('SET NAMES utf8mb4 COLLATE utf8mb4_unicode_520_ci')
    await c.query("SET time_zone='+00:00'")
    return await fn(c)
  } finally {
    c.release()
  }
}
let shared: ReturnType<typeof pool> | undefined
export async function tx<T>(env: Env, fn: (c: DB) => Promise<T>, retries = 0) {
  if (!shared) {
    shared = pool(env)
    process.once('sveltekit:shutdown', () => void shared?.end())
  }
  return withDB(shared, (c) => transaction(c, fn, retries))
}
// Opt in only for replayable operations. Never retry a failed commit or a lost connection.
export async function transaction<T>(c: DB, fn: (c: DB) => Promise<T>, retries: number) {
  for (let attempt = 0; ; attempt++) {
    await c.beginTransaction()
    let value: T
    try {
      value = await fn(c)
    } catch (e) {
      await c.rollback()
      if (attempt >= retries || (e as { code?: string })?.code !== 'ER_LOCK_DEADLOCK') throw e
      await new Promise((resolve) => setTimeout(resolve, 10 * (attempt + 1)))
      continue
    }
    try {
      await c.commit()
    } catch (e) {
      await c.rollback()
      throw e
    }
    return value
  }
}
export async function ready(c: DB) {
  const [r] = await rows(
    c,
    'SELECT @@collation_database db,@@collation_connection conn,@@character_set_client client,@@character_set_results results,(SELECT MAX(filename) FROM schema_migration) latest',
  )
  if (
    r.db !== collation ||
    r.conn !== collation ||
    r.client !== 'utf8mb4' ||
    r.results !== 'utf8mb4' ||
    r.latest !== '033_import_retention.sql'
  )
    throw Error('DB unavailable')
}
