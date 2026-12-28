import { json } from '@sveltejs/kit'
import { env } from '$env/dynamic/private'
import { ready, tx } from '$lib/server/db'
export async function GET() {
  const headers = { 'cache-control': 'no-store' }
  try {
    await tx(env, ready)
    return json({ status: 'ready' }, { headers })
  } catch {
    return json({ status: 'unavailable' }, { headers, status: 503 })
  }
}
