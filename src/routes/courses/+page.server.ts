import { publishedCourses } from '$lib/server/catalog'
import type { PageServerLoad } from './$types'
export const load: PageServerLoad = async ({ setHeaders }) => {
  setHeaders({ 'cache-control': 'no-store' })
  return { courses: await publishedCourses() }
}
