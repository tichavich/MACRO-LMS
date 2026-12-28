import { requireThat } from '$lib/server/access'
import { redirect, isHttpError } from '@sveltejs/kit'
import { env } from '$env/dynamic/private'
import { actor } from '$lib/server/access'
import { tx } from '$lib/server/db'
import type { PageServerLoad } from './$types'
export const load: PageServerLoad = async ({ cookies, setHeaders }) => {
  setHeaders({ 'cache-control': 'private,no-store' })
  try {
    const user = await tx(env, (c) => actor(c, cookies.get('macro')))
    requireThat(user.role === 'TEACHER')
    return { user }
  } catch (e) {
    if (isHttpError(e, 401)) redirect(303, '/login')
    throw e
  }
}
