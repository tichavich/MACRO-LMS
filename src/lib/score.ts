import { Decimal } from 'decimal.js'
import { z } from 'zod'
const pct = z.number().finite().min(0).max(100)
export function weighted(values: (number | string | null)[], weights: number[]) {
  if (
    !values.length ||
    values.length !== weights.length ||
    weights.some((n) => !Number.isInteger(n) || n <= 0) ||
    weights.reduce((s, n) => s + n, 0) !== 100
  )
    throw Error('น้ำหนักไม่ถูกต้อง')
  if (values.includes(null)) return null
  return values
    .reduce<Decimal>((sum, x, i) => {
      const value = new Decimal(x!)
      if (!value.isFinite() || value.lt(0) || value.gt(100)) throw Error('คะแนนนอกช่วง')
      return sum.add(value.mul(weights[i]))
    }, new Decimal(0))
    .div(100)
}
export function scale(value: string, max: number, places = 2) {
  if (!Number.isFinite(max) || max <= 0 || !Number.isInteger(places) || places < 0 || places > 4)
    throw Error('คะแนนเต็มหรือทศนิยมไม่ถูกต้อง')
  return new Decimal(value).mul(max).div(100).toFixed(places, Decimal.ROUND_HALF_UP)
}
export const grading = z.object({
  stages: z.array(pct).length(4),
  rubric: z.array(pct).length(3),
  impact: pct,
  peer: z.boolean(),
  reason: z.string().trim().max(1000).optional(),
  previous: z.number().int().nonnegative(),
})
export function calculate(
  g: z.infer<typeof grading>,
  weights: number[],
  indicators: number[],
  peers: number[],
) {
  const stages = g.stages.map(String)
  if (g.peer && peers.length >= 2) {
    const avg = Decimal.sum(...peers).div(peers.length)
    stages[2] = weighted([stages[2], avg.toString()], [70, 30])!.toString()
  }
  const o1 = weighted(g.rubric, indicators)!.toString(),
    o2 = String(g.impact)
  const o = weighted([o1, o2], [60, 40])!.toString()
  const development = weighted([...stages, o], weights)!.toFixed(2, Decimal.ROUND_HALF_UP)
  return {
    development,
    o1,
    o2,
    o,
    peerReason: !g.peer
      ? 'ครูประเมิน'
      : peers.length < 2
        ? 'ครู 100% เนื่องจากรีวิวไม่ครบสองราย'
        : 'ครู 70% เพื่อน 30%',
  }
}
