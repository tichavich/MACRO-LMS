import { test, expect } from '@playwright/test'
import { play, send } from './support'
import { newSchool } from './new-school'
import { science } from './content'

// Opt in with P14_PROFILE on an isolated test database. No timing threshold on shared machines.
async function prepare(key: number, random = false) {
  const { login, room } = await newSchool(35)
  const teacher = await login('teacher')
  const design = science(true)
  design.title += ' ' + key
  design.paper!.questions.pop()
  design.paper!.release = 'graded'
  if (random) {
    design.paper!.shuffle = true
    design.paper!.mixOptions = true
  }
  const first = design.paper!.questions[0]
  if (first.kind !== 'choice') throw Error('Expected multiple choice')
  first.key = key
  const version = (await send(teacher, 'design', { design })).id
  const run = (await send(teacher, 'open', { classId: room, version, due: '2030-12-31' })).id
  const teach = play(teacher, run)
  const clients = []
  for (let i = 1; i <= 35; i++) clients.push(await login(String(i).padStart(4, '0')))
  const players = clients.map((c) => play(c, run))
  const ids = await Promise.all(
    players.map(async (p) => {
      const { id } = await p('view')
      await p('read')
      await p('kw', { k: 'น้ำ', w: 'ไอน้ำ' })
      await p('question', { text: 'น้ำแข็งเปลี่ยนสถานะได้อย่างไร' })
      return id
    }),
  )
  await teach('topics', { topics: ['อุณหภูมิ', 'น้ำแข็ง', 'ไอน้ำ'] })
  await Promise.all(players.map((p) => p('vote', { index: 0 })))
  await teach('close')
  await teach('map', { mapping: [0, 1, 1, 2, 2] })
  for (const student of ids) await teach('diagnose', { student, score: null, text: 'ประเมินแล้ว' })
  for (const q of [1, 2, 3, 4]) await Promise.all(players.map((p) => p('quest', { q, text: 'ทดลอง' })))
  return players.map((p, i) => ({ p, answer: i % 2, key, title: design.title, teach, student: ids[i] }))
}
if (process.env.P14_PROFILE === '1')
  test('P14.5 two classes with different keys submit 70 independent attempts', async () => {
    test.setTimeout(240000)
    const all = (await Promise.all([prepare(0), prepare(1)])).flat()
    async function burst(name: string, write: (s: (typeof all)[number]) => Promise<unknown>) {
      const start = performance.now()
      const times = await Promise.all(
        all.map(async (s) => {
          await write(s)
          return Math.round(performance.now() - start)
        }),
      )
      times.sort((a, b) => a - b)
      console.log(name, {
        n: times.length,
        p95Ms: times[Math.ceil(times.length * 0.95) - 1],
        maxMs: times.at(-1),
      })
    }
    await burst('start', ({ p }) => p('start'))
    await burst('choice', ({ p, answer }) => p('answer', { index: 0, revision: 0, answer }))
    await burst('boolean', ({ p }) => p('answer', { index: 1, revision: 1, answer: true }))
    await burst('finish', ({ p }) => p('finish', { revision: 2 }))
    await Promise.all(
      all.map(async ({ p, key, answer, title }) => {
        const v = await p('view')
        expect(v.phase).toBe('C')
        expect(v.design.title).toBe(title)
        expect(v.exam).toMatchObject({
          answers: [answer, true],
          total: key === answer ? 5 : 3,
          revision: 3,
          status: 'released',
        })
      }),
    )
  })
if (process.env.P15_PROFILE === '1')
  test('P15.5 seventy shuffled exams and retakes with aggregate reconciliation', async () => {
    test.setTimeout(240000)
    const classes = await Promise.all([prepare(0, true), prepare(1, true)])
    const all = classes.flat()
    for (const round of [1, 2]) {
      if (round === 2)
        await Promise.all(
          all.map(({ teach, student }) => teach('grant', { student, revision: 3, reason: 'ซ้อมสอบซ่อม' })),
        )
      await Promise.all(all.map(({ p }) => (round === 1 ? p('start') : p('retake', { revision: 4 }))))
      const views = await Promise.all(all.map(({ p }) => p('view')))
      const start = performance.now()
      await Promise.all(
        all.map(async ({ p, key }, i) => {
          const exam = views[i].exam
          expect(exam.round).toBe(round)
          expect(exam.keys).toBeUndefined()
          if (round === 2) expect(exam.decisions.at(-1).previous.total).toBe(3)
          for (const [index, q] of exam.questions.entries()) {
            const answer =
              q.kind === 'boolean'
                ? true
                : q.options.indexOf(['การแข็งตัว', 'การหลอมเหลว'][round === 2 ? key : 1 - key])
            await p('answer', { index, revision: exam.revision + index, answer })
          }
          await p('finish', { revision: exam.revision + 2 })
        }),
      )
      console.log('round', round, '70 x (2 saves and submit) ms', Math.round(performance.now() - start))
      for (const group of classes) {
        const { analytics } = await group[0].teach('view')
        expect(analytics).toMatchObject({ average: round === 1 ? 3 : 5, checked: 35 })
        expect(analytics.questions[0].choices[round === 1 ? 1 - group[0].key : group[0].key].count).toBe(
          35,
        )
        expect(analytics.questions[0].seen).toBe(35)
        for (const person of analytics.people)
          expect(person).toMatchObject({ round, status: 'released', score: round === 1 ? 3 : 5 })
      }
    }
  })
