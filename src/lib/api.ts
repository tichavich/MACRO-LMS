export async function api(op: string, data: object = {}, key: string = crypto.randomUUID()) {
  const response = await fetch('/api/v1/' + op, {
    method: 'POST',
    headers: { 'Idempotency-Key': key, 'content-type': 'application/json' },
    body: JSON.stringify(data),
  })
  const result = await response.json()
  if (!response.ok) {
    if (response.status === 401 && op !== 'login') location.replace('/login')
    throw Object.assign(Error(result.message ?? 'ดำเนินการไม่ได้'), { status: response.status })
  }
  return result
}
export function message(e: unknown) {
  return e instanceof Error ? e.message : 'เกิดข้อผิดพลาด'
}
