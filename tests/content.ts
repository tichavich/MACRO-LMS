import { fractions, type Design, type Paper } from '../src/lib/design'
export const paper: Paper = {
  minutes: 12,
  release: 'teacher',
  questions: [
    {
      kind: 'choice',
      prompt: 'น้ำแข็งเปลี่ยนเป็นน้ำเรียกว่าอะไร',
      options: ['การแข็งตัว', 'การหลอมเหลว', 'การระเหย'],
      key: 1,
      points: 2,
    },
    { kind: 'boolean', prompt: 'น้ำเดือดกลายเป็นไอ', key: true, points: 3 },
    { kind: 'short', prompt: 'อธิบายหยดน้ำข้างแก้ว', rubric: 'แนวตรวจส่วนตัว การควบแน่น', points: 5 },
  ],
}
export function science(quiz = false): Design {
  const d = fractions()
  return {
    ...d,
    quiz,
    paper: quiz ? structuredClone(paper) : undefined,
    title: 'น้ำเปลี่ยนสถานะได้อย่างไร',
    prompt: 'ทำไมน้ำแข็งจึงละลาย',
    reading: 'น้ำอยู่ได้หลายสถานะ',
    alternative: 'สังเกตน้ำที่บ้าน',
    activities: d.activities.map((a, i) => ({ ...a, title: 'กิจกรรมเรื่องน้ำ ' + (i + 1) })),
    indicators: d.indicators.map((a, i) => ({
      ...a,
      name: 'ทักษะ ' + (i + 1),
      criterion: 'บรรยายการทดลอง ' + (i + 1),
    })),
    content: {
      format: 2,
      quests: Array.from({ length: 5 }, (_, i) => ({
        instruction: 'บันทึกอุณหภูมิ ' + (i + 1),
        hints: ['ดูระดับปรอท ' + (i + 1)],
      })),
      artifact: { title: 'รายงานสถานะน้ำ', instruction: 'เปรียบเทียบผลการสังเกต' },
    },
  }
}
