import { json } from '@sveltejs/kit'
export const GET = () => json({ status: 'live' }, { headers: { 'cache-control': 'no-store' } })
