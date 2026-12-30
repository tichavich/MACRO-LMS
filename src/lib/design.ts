import { z } from 'zod'
export const phases = [
  'M',
  'M',
  'M',
  'A1',
  'A2',
  'A2',
  'A2',
  'A2',
  'A2',
  'C',
  'R',
  'R',
  'R',
  'O1',
  'O2',
] as const
const text = z.string().trim().min(1).max(2000)
const percent = z.number().int().min(0).max(100)
// Absence of content identifies an immutable P13 unit with the original quiz.
const contentSchema = z.object({
  format: z.literal(2),
  quests: z.array(z.object({ instruction: text, hints: z.array(text).max(3) })).length(5),
  artifact: z.object({ title: text, instruction: text }),
})
const common = { prompt: text, points: z.number().int().min(1).max(100) }
const question = z.discriminatedUnion('kind', [
  z.object({
    ...common,
    kind: z.literal('choice'),
    options: z.array(text.max(300)).min(2).max(6),
    key: z.number().int().nonnegative(),
  }),
  z.object({ ...common, kind: z.literal('boolean'), key: z.boolean() }),
  z.object({ ...common, kind: z.literal('short'), rubric: text }),
])
export const questionSchema = question.refine(
  (q) =>
    q.kind !== 'choice' || (q.key < q.options.length && new Set(q.options).size === q.options.length),
)
export const paperSchema = z
  .object({
    shuffle: z.boolean().optional(),
    mixOptions: z.boolean().optional(),
    draw: z.number().int().positive().optional(),
    minutes: z.number().int().min(1).max(180),
    release: z.enum(['graded', 'teacher']),
    questions: z.array(questionSchema).min(1).max(30),
  })
  .refine(
    (p) =>
      p.draw === undefined ||
      (p.shuffle &&
        p.draw <= p.questions.length &&
        (p.draw === p.questions.length || p.questions.every((q) => q.points === p.questions[0].points))),
  )
export type Paper = z.infer<typeof paperSchema>
export type Question = Paper['questions'][number]
export type Content = z.infer<typeof contentSchema>
export const schema = z.object({
  content: contentSchema.optional(),
  paper: paperSchema.optional(),
  title: text,
  prompt: text,
  reading: text,
  alternative: text,
  rights: text,
  quota: z.number().int().min(1).max(2),
  group: z.boolean(),
  quiz: z.boolean(),
  weights: z.array(percent).length(5),
  indicators: z.array(z.object({ name: text, weight: percent, criterion: text })).length(3),
  activities: z
    .array(
      z.object({
        title: text,
        minutes: z.number().int().positive(),
        after: z.number().int().min(0).max(15),
        paths: z.array(z.string()),
        covers: z.array(z.number().int().min(1).max(3)),
      }),
    )
    .length(15),
})
export type Design = z.infer<typeof schema>
// This projection is shared by runs, lesson views and the Studio learner preview.
// Never send the source paper (keys, rubrics) in a classroom payload.
export function classroomDesign(d: Design): Design {
  const { paper: _paper, ...safe } = d
  return safe
}
export function publicQuestions(paper: Paper) {
  return paper.questions.map((q) => ({
    kind: q.kind,
    prompt: q.prompt,
    points: q.points,
    ...(q.kind === 'choice' ? { options: q.options } : {}),
  }))
}
export type PublicQuestion = ReturnType<typeof publicQuestions>[number]
export const paths = ['REMEDIAL', 'CORE', 'ENRICHMENT']
export function fractions(): Design {
  const minutes = [10, 30, 20, 30, 45, 60, 60, 45, 45, 180, 30, 60, 30, 45, 75]
  return {
    title: 'หน่วยที่ 3 · เศษส่วน',
    prompt: 'ปรับสูตรอาหารและแบ่งให้แต่ละคนอย่างยุติธรรมได้อย่างไร',
    reading: 'ถ้าแบ่งพิซซ่าหนึ่งถาดเป็น 4 ส่วนเท่ากัน แต่ละคนได้ 1/4 ถาด ตัวเศษบอกจำนวนส่วนที่ได้ ตัวส่วนบอกจำนวนส่วนทั้งหมด',
    alternative: 'พับกระดาษเป็นสี่ส่วนเท่า ๆ กัน ระบายสีหนึ่งส่วนแทนหนึ่งในสี่',
    rights: 'สื่อที่ครูจัดทำเอง',
    quota: 1,
    group: false,
    quiz: false,
    weights: [10, 25, 30, 20, 15],
    indicators: ['เข้าใจปริมาณ', 'คำนวณสัดส่วน', 'ใช้แก้ปัญหาจริง'].map((name, i) => ({
      name,
      weight: i === 1 ? 40 : 30,
      criterion: ['แสดงเศษและส่วนได้ถูกต้อง', 'คำนวณและแสดงวิธีเทียบสูตร', 'อธิบายผลที่เกิดขึ้นจริง'][i],
    })),
    activities: [
      'อ่านเรื่องแบ่งพิซซ่า',
      'ตั้งคำถามและโหวต',
      'บันทึก K และ W',
      'จัดกลุ่มตัวอย่างเศษส่วน',
      'Q1 อธิบายเศษและส่วน',
      'Q2 ทดลองแปลงจำนวนคละและเทียบปริมาณ',
      'Q3 เปรียบเทียบสูตรอาหารในกลุ่ม',
      'Q4 อ่านฉลากและคำนวณสัดส่วน',
      'Q5 สัมภาษณ์เรื่องการแบ่งอาหาร',
      'สร้างตารางปรับสูตรและเติม L',
      'นำเสนอวิธีคำนวณ',
      'รีวิวสองชิ้น',
      'สะท้อนคิดสี่ข้อ',
      'ส่งตารางและเหตุผล',
      'ทดลองใช้จริงและบันทึกผล',
    ].map((title, i) => ({
      title,
      minutes: minutes[i],
      after: i === 8 || i === 9 ? 7 : i,
      paths: [...paths],
      covers: i === 13 ? [1, 2, 3] : [],
    })),
  }
}
export function validate(d: Design) {
  const errors: string[] = [],
    warnings: string[] = []
  if (d.paper && !paperSchema.safeParse(d.paper).success)
    errors.push('ตรวจเวลา 1–180 นาที โจทย์ 1–30 ข้อ คะแนนเต็มจำนวน 1–100 ตัวเลือกไม่ซ้ำ เฉลยและแนวตรวจ')
  if (errors.length) return { errors, warnings }
  if (!schema.safeParse(d).success) return { errors: ['ตรวจช่องว่าง เวลา และโควตา 1–2 ชิ้น'], warnings }
  if (d.content ? d.quiz !== !!d.paper : !!d.paper) errors.push('ตรวจการเปิดแบบทดสอบและชุดข้อสอบของรุ่นนี้')
  for (const arr of [d.weights, d.indicators.map((i) => i.weight)])
    if (arr.reduce((a, b) => a + b, 0) !== 100 || arr.includes(0))
      errors.push('น้ำหนักต้องมากกว่า 0 และรวม 100')
  for (const i of [1, 2, 3]) if (!d.activities[13].covers.includes(i)) errors.push('O1 ขาด I' + i)
  d.activities.forEach((a, i) => {
    if (a.after > i || [8, 9].includes(a.after))
      errors.push('F' + (i + 1) + ' ตรวจลำดับก่อนเรียน ห้ามวนกลับหรือบังคับงานเลือก')
  })
  for (const p of paths) {
    if (
      d.activities.some((a, i) => i !== 7 && i !== 8 && !a.paths.includes(p)) ||
      d.activities.slice(7, 9).filter((a) => a.paths.includes(p)).length < d.quota
    )
      errors.push(p + ' มีงานบังคับหรืองานเลือกไม่พอ')
  }
  const totals = [0, 0, 0, 0, 0]
  d.activities.forEach((a, i) => {
    if (i !== 8 || d.quota === 2) totals['MACRO'.indexOf(phases[i][0])] += a.minutes
  })
  if (totals.join() !== '60,240,180,120,120' || d.activities[7].minutes !== d.activities[8].minutes)
    warnings.push('เวลาต่างจากเส้นทางแนะนำ 12 ชั่วโมง')
  return { errors, warnings }
}

// P13 versions have no content block. Only materialise defaults in an editor copy.
export function legacyContent(d: Design): Content {
  return {
    format: 2,
    quests: d.activities.slice(4, 9).map((a) => ({
      instruction: a.title,
      hints: ['ลองวาดภาพ', 'แบ่งเป็นส่วนเท่ากัน', 'เทียบกับครึ่งหนึ่ง'],
    })),
    artifact: { title: 'ตารางปรับสูตร', instruction: 'สร้างตารางแสดงการแบ่งส่วนและอธิบายวิธีทำ' },
  }
}

export function newUnit(): Design {
  const d = fractions()
  const names = [
    'อ่านสถานการณ์',
    'ตั้งคำถามและโหวต',
    'บันทึก K และ W',
    'ทบทวนความรู้เดิม',
    'Q1 สังเกต',
    'Q2 อธิบาย',
    'Q3 เปรียบเทียบ',
    'Q4 สำรวจเพิ่มเติม',
    'Q5 ยกตัวอย่าง',
    'สร้างชิ้นงานและเติม L',
    'นำเสนอ',
    'รีวิวสองชิ้น',
    'สะท้อนคิดสี่ข้อ',
    'ส่งหลักฐานตามตัวชี้วัด',
    'ทดลองใช้จริงและบันทึกผล',
  ]
  return {
    ...d,
    title: '',
    prompt: '',
    reading: '',
    alternative: '',
    rights: '',
    activities: d.activities.map((a, i) => ({ ...a, title: names[i] })),
    indicators: d.indicators.map((a) => ({ ...a, name: '', criterion: '' })),
    content: {
      format: 2,
      quests: Array.from({ length: 5 }, () => ({ instruction: '', hints: [] })),
      artifact: { title: '', instruction: '' },
    },
  }
}
