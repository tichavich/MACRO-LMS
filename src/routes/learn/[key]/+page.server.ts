import { actor } from '$lib/server/access'
import { tx } from '$lib/server/db'
import { env } from '$env/dynamic/private'
import { accessRun } from '$lib/server/lesson'
import { identifier } from '$lib/server/studio'
import type { PageServerLoad } from './$types'
export const load: PageServerLoad = async ({ cookies, params, setHeaders }) => {
  setHeaders({ 'cache-control': 'private,no-store' })
  return tx(env, async (c) => {
    const a = await actor(c, cookies.get('macro'))
    const { run } = await accessRun(c, a, identifier.parse(params.key))
    return {
      run,
      member: a.id,
      user: { id: a.id, role: a.role, display_name: a.display_name, code: a.code },
    }
  })
}
