import { test, expect } from '@playwright/test'
import { presented, reflection } from './support'
test('T05 T27 small class, substitute and reflection', async ({ page }) => {
  const {
    players: [p],
    teach,
    ids: [student],
    login,
    run,
  } = await presented()
  await teach('assign')
  expect((await p('view')).review.tasks).toEqual([])
  await p('reflect', reflection, 409)
  await teach('substitute', { student, text: 'ตรวจแบบฝึกทบทวนแล้ว' })
  await p('reflect', { ...reflection, a3: '' }, 422)
  await login('0001', page.request)
  await page.goto('/learn/' + run)
  await expect(page.getByText('ครูรับรองงานทดแทนแล้ว')).toBeVisible()
  await p('reflect', reflection)
  await expect(page.getByText('ขั้นปัจจุบัน · O')).toBeVisible()
})
test('T06 T26 T27 blind review excludes own team and preserves original', async () => {
  const { players, teach, ids } = await presented(true, 5)
  const texts = ['ตารางทดลองหนึ่ง', 'ตารางทดลองสอง', 'ตารางทดลองสาม']
  await teach('approve', { student: ids[0], text: 'นักเรียน 0001.pdf', checked: true }, 422)
  for (const [i, text] of texts.entries())
    await teach('approve', { student: ids[i * 2], text, checked: true })
  await teach('assign')
  await teach('assign')
  for (const [i, p] of players.entries()) {
    const { review } = await p('view')
    expect(review.tasks).toHaveLength(2)
    for (const task of review.tasks) {
      expect(Object.keys(task).sort()).toEqual(['key', 'text'])
      expect(task.text).not.toBe(texts[Math.floor(i / 2)])
      const good = {
        key: task.key,
        level: 4,
        first: 'คิดได้ดี',
        second: 'ชัดเจน',
        advice: 'ควรระบุสัดส่วนของวัตถุดิบเพิ่มเติมในตารางเพื่อให้เข้าใจง่ายขึ้น',
      }
      await p('feedback', { ...good, second: '' }, 422)
      await p('feedback', { ...good, advice: 'สั้น' }, 422)
      await p('feedback', good)
    }
  }
  const p = players[0],
    before = await p('view')
  await p('reflect', { ...reflection, revision: 'ปรับตารางตามข้อเสนอแนะ' })
  const after = await p('view')
  expect(after.works[0].parent_id).toBe(before.p.submitted)
  expect(after.p.reflection.version).toBe(after.works[0].id)
  expect(after.review.received).toEqual(before.review.received)
  expect(after.review.received.length).toBeGreaterThanOrEqual(2)
})
