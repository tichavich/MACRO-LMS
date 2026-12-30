import { env } from '$env/dynamic/private'
import { actor, requireThat } from '$lib/server/access'
import { tx } from '$lib/server/db'
import type { PageServerLoad } from './$types'
export const load: PageServerLoad = async ({ cookies, setHeaders }) => {
  setHeaders({ 'cache-control': 'private,no-store' })
  return tx(env, async (c) => {
    const { id, role, code, display_name } = await actor(c, cookies.get('macro'))
    requireThat(role === 'GUARDIAN')
    return { user: { id, role, code, display_name } }
  })
}
