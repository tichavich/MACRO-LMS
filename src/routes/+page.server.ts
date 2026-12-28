import { publishedCourses } from '$lib/server/catalog'
import type { PageServerLoad } from './$types'
export const load: PageServerLoad = async ({ setHeaders }) => {
  setHeaders({ 'cache-control': 'no-store' })
  const all = await publishedCourses()
  const featured = all.filter((c) => c.featured).slice(0, 3)
  return { featured, latest: all.slice(0, 3) }
}
