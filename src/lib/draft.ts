import { get, set, del } from 'idb-keyval'
import { api } from './api'

export type Draft = {
  body: string
  summary: string
  sources: string
  file_id: string | null
  base: string | null
  event: string
}
type Envelope = { iv: Uint8Array<ArrayBuffer>; cipher: ArrayBuffer; expires: number }
const codec = new TextEncoder()
const aad = (name: string, expires: number) => codec.encode(JSON.stringify([name, expires]))
export async function draftKey(run: string, member: string) {
  const r = await api('lesson', { action: 'draftKey', run, member })
  return crypto.subtle.importKey(
    'raw',
    Uint8Array.from(atob(r.key), (ch) => ch.charCodeAt(0)),
    'AES-GCM',
    false,
    ['encrypt', 'decrypt'],
  )
}
export async function storeDraft(name: string, key: CryptoKey, draft: Draft) {
  const iv = crypto.getRandomValues(new Uint8Array(12)),
    expires = Date.now() + 86400000
  const cipher = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: aad(name, expires) },
    key,
    codec.encode(JSON.stringify(draft)),
  )
  await set(name, { iv, expires, cipher })
}
export async function recoverDraft(name: string, key: CryptoKey) {
  const saved = await get<Envelope | Draft>(name)
  if (!saved) return
  // Upgrade existing device-only drafts without syncing them.
  if ('body' in saved) {
    await storeDraft(name, key, saved)
    return saved
  }
  if (!Number.isFinite(saved.expires) || saved.expires <= Date.now()) {
    await del(name)
    return
  }
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: saved.iv, additionalData: aad(name, saved.expires) },
    key,
    saved.cipher,
  )
  return JSON.parse(new TextDecoder().decode(plain)) as Draft
}
