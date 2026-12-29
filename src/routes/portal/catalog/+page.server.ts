import { actor } from '$lib/server/access'
import { tx } from '$lib/server/db'
import { env } from '$env/dynamic/private'
import { manage } from '$lib/server/catalog'
import type { Managed } from '$lib/catalog'
import type { PageServerLoad } from './$types'
export const load: PageServerLoad = async ({ cookies, setHeaders }) => {
  setHeaders({ 'cache-control': 'private,no-store' })
  return tx(env, async (c) => {
    const a = await actor(c, cookies.get('macro'))
    const entries = (await manage(c, a, { action: 'list' })) as Managed[]
    return { entries, user: { id: a.id, role: a.role, display_name: a.display_name, code: a.code } }
  })
}
