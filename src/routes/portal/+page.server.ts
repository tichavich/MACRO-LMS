import { redirect, isHttpError } from '@sveltejs/kit'
import { env } from '$env/dynamic/private'
import { actor } from '$lib/server/access'
import { tx } from '$lib/server/db'
import type { PageServerLoad } from './$types'
export const load: PageServerLoad = async ({ cookies, setHeaders }) => {
  setHeaders({ 'cache-control': 'private,no-store' })
  try {
    return { user: await tx(env, (c) => actor(c, cookies.get('macro'))) }
  } catch (e) {
    if (isHttpError(e, 401)) redirect(303, '/login')
    throw e
  }
}
