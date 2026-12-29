import type { Phase } from './summary'
export const stages = ['M', 'A', 'C', 'R', 'O'] as const
export const titles = { M: 'ตั้งคำถาม', A: 'ทำภารกิจ', C: 'สร้างชิ้นงาน', R: 'สะท้อนคิด', O: 'นำไปใช้จริง' }
export const colors = { M: '#f97316', A: '#0ea5e9', C: '#22c55e', R: '#8b5cf6', O: '#ec4899' }
export function stage(phase: Phase) {
  return phase === 'DONE' ? 'O' : phase === 'A1' || phase === 'A2' ? 'A' : phase
}
export function dueDate(iso: string) {
  return new Intl.DateTimeFormat('th-TH', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(iso + 'T00:00:00Z'))
}
