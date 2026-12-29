import { test, expect } from '@playwright/test'
import { fractions } from '../src/lib/design'
import { newSchool } from './new-school'
import { send, play, work, reflection, log, marks, mapping } from './support'

test('P11.5 new school, three authors, six anonymous reviews, one reconciled export', async () => {
  const { login, room } = await newSchool(3)
  const teacher = await login('teacher'),
    reg = await login('registrar')
  const learners = await Promise.all(['0001', '0002', '0003'].map((x) => login(x)))
  try {
    const { id: version } = await send(teacher, 'design', {
      design: { ...fractions(), group: false, quiz: false },
    })
    const { id: run } = await send(teacher, 'open', { classId: room, version, due: '2030-01-25' })
    const teach = play(teacher, run),
      players = learners.map((c) => play(c, run))
    const ids: string[] = []
    for (const [i, p] of players.entries()) {
      ids.push((await p('view')).id)
      await p('read')
      await p('question', { text: 'เราจะแบ่งเนื้อเค้กอย่างไรให้เท่ากัน ' + i })
      await p('kw', { k: 'สัดส่วน', w: 'แบ่งอย่างไร' })
    }
    await teach('topics', { topics: ['แบ่ง', 'เทียบ', 'ใช้จริง'] })
    for (const p of players) await p('vote', { index: 0 })
    await teach('close')
    await teach('map', { mapping: [0, 1, 1, 2, 2] })
    for (const [i, p] of players.entries()) {
      const student = ids[i]
      await teach('diagnose', { student, score: null, text: 'K/W' })
      for (const q of [1, 2, 3, 4]) await p('quest', { q, text: 'คำตอบ ' + q })
      const { version } = await p('submit', { ...work, member: student })
      await p('L', { text: 'เรียนรู้การเทียบสัดส่วน', member: student })
      await p('present', { text: 'นำเสนอในชั้นเรียน' })
      const copy = { version, checked: true, text: 'ตัวอย่างการเทียบสัดส่วน ' + i }
      await p('submitCopy', { ...copy, revision: 0 })
      await teach('approve', { ...copy, student, revision: 1 })
    }
    await teach('assign')
    for (const [i, p] of players.entries()) {
      const { review } = await p('view')
      expect(review.tasks).toHaveLength(2)
      for (const task of review.tasks) {
        expect(task.text).not.toBe('ตัวอย่างการเทียบสัดส่วน ' + i)
        expect(Object.keys(task).sort()).toEqual(['key', 'text'])
        await p('feedback', {
          key: task.key,
          first: 'สัดส่วนถูกต้อง',
          second: 'ตัวอย่างชัดเจน',
          advice: 'ควรเพิ่มตารางเปรียบเทียบปริมาณทั้งก่อนและหลังแบ่ง',
          level: 4,
        })
      }
    }
    for (const [i, p] of players.entries()) {
      const student = ids[i]
      expect((await p('view')).review.received).toHaveLength(2)
      await p('reflect', reflection)
      for (const part of ['O1', 'O2']) {
        await p('evidence', { ...log, part })
        await teach('assess', { student, part, status: 'PASSED', note: 'ตรวจครบ' })
      }
      const { result } = await teach('grade', { ...marks, student, peer: i !== 0 })
      expect(result.o).toBe('92')
      if (i === 0) expect(result.development).toBe('86.80')
      else expect(result.peerReason).toContain('70%')
    }
    const preview = await send(teacher, 'previewExport', { run, mapping })
    expect(preview.lines).toHaveLength(3)
    const data = { run, mapping, digest: preview.digest }
    const batch = await send(teacher, 'export', data)
    await send(teacher, 'export', data, 412)
    const { csv } = await send(reg, 'download', batch)
    expect(csv.trim().split('\r\n')).toHaveLength(4)
    expect(csv).toContain('0001,OUTCOME-03,18.40,20.00,1')
    const items = await send(reg, 'items')
    expect(items).toHaveLength(3)
    for (const item of items)
      await send(reg, 'reconcile', {
        id: item.id,
        status: 'ACCEPTED',
        receipt: 'ซ้อม ' + item.student_code,
      })
    for (const p of players)
      expect((await p('view')).receipts).toMatchObject([{ status: 'ACCEPTED', score: '18.40' }])
    expect((await send(teacher, 'previewExport', { run, mapping })).lines).toHaveLength(0)
  } finally {
    await Promise.all([...learners, teacher, reg].map((c) => c.dispose()))
  }
})
