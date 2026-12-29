import { z } from 'zod'
export const covers = ['math', 'space', 'plant', 'language', 'art', 'code'] as const
export const coverLabels = ['คณิตศาสตร์', 'อวกาศ', 'ธรรมชาติ', 'ภาษา', 'ศิลปะ', 'เทคโนโลยี']
const text = (max: number) => z.string().trim().min(1).max(max)
export const listing = z.object({
  title: text(100),
  subject: text(60),
  grade: text(30),
  instructor: text(80),
  hours: z.number().int().min(1).max(999),
  cover: z.enum(covers),
  featured: z.boolean(),
  summary: text(650),
  goals: z.array(text(240)).min(1).max(15),
  units: z.array(text(160)).min(1).max(50),
  assessment: text(600),
})
export type Listing = z.infer<typeof listing>
export type Course = Listing & { id: string; publishedOn: string }
export type Managed = { id: string; revision: number; draft: Listing; online: boolean }
export const emptyListing = (): Listing => ({
  title: '',
  subject: '',
  grade: '',
  instructor: '',
  hours: 12,
  cover: 'math',
  featured: false,
  summary: '',
  goals: [],
  units: [],
  assessment: '',
})
