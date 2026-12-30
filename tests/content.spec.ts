import { test, expect } from '@playwright/test'
import { classroom, send, play, learning } from './support'
import { science } from './content'
test('P14.1 the pinned unit is public to its class without paper or answer key', async () => {
  const f = await classroom(),
    design = science(true)
  const { id: version } = await send(f.teacher, 'design', { design })
  const { id: run } = await send(f.teacher, 'open', { ...f.open, version })
  const student = await f.login('0001'),
    parent = await f.login('parent')
  const [original] = await send(f.teacher, 'versions')
  expect(original.design).toEqual(design)
  await send(f.teacher, 'design', { version, design: { ...design, title: 'รุ่นถัดไป' } })
  const [unit] = await send(student, 'runs')
  const view = await play(student, run)('view')
  for (const d of [unit.design, view.design, (await play(f.teacher, run)('view')).design]) {
    expect(d.title).toBe(design.title)
    expect(d.content).toEqual(design.content)
    expect(d).not.toHaveProperty('paper')
  }
  for (const data of [
    view,
    unit,
    await send(student, 'myProgress'),
    await send(parent, 'childProgress', { id: view.id }),
  ]) {
    expect(JSON.stringify(data)).not.toMatch(/แนวตรวจส่วนตัว|น้ำแข็งเปลี่ยนเป็นน้ำเรียกว่าอะไร/)
  }
  await send(student, 'versions', {}, 403)
  await send(parent, 'versions', {}, 403)
  await play(parent, run)('view', {}, 403)
  await play(await f.login('0006'), run)('view', {}, 403)
  await play(await f.login('teacher', undefined, true), run)('view', {}, 403)
  const { id: invalid } = await send(f.teacher, 'design', { design: { ...design, paper: undefined } })
  await send(f.teacher, 'open', { ...f.open, version: invalid }, 422)
})
test('P14.1 P13 quiz state and current attempt survive creating a new content version', async () => {
  const f = await learning(false, true)
  await f.complete()
  const [p] = f.players
  await p('start')
  await p('answer', { text: '1/2' })
  const previous = (await p('view')).p.quiz
  await send(f.teacher, 'design', { version: f.version, design: science() })
  const again = play(await f.login('0001'), f.run)
  await again('start')
  expect((await again('view')).p.quiz).toEqual(previous)
  await again('finish')
  expect((await again('view')).p.quiz).toMatchObject({ score: 100, done: true, end: previous.end })
  expect((await again('view')).phase).toBe('C')
})
