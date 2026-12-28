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
export const schema = z.object({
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
  if (!schema.safeParse(d).success) return { errors: ['ตรวจช่องว่าง เวลา และโควตา 1–2 ชิ้น'], warnings }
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
