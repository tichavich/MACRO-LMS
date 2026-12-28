import { publishedCourses } from '$lib/server/catalog'
import { error } from '@sveltejs/kit'
import type { PageServerLoad } from './$types'
export const load: PageServerLoad = async ({ params, setHeaders }) => {
  setHeaders({ 'cache-control': 'no-store' })
  const [course] = await publishedCourses(params.id)
  if (!course) error(404, 'ไม่พบหลักสูตร')
  return { course }
}
