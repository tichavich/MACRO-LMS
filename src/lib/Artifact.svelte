<script lang="ts">
  import { onMount } from 'svelte'
  import { get, set, del } from 'idb-keyval'
  import { message, api } from './api'
  import type { Student, Work } from './lesson'
  import Task from './Task.svelte'
  let {
    works,
    p,
    run,
    member,
    teacher,
    act,
    refresh,
  }: {
    works: Work[]
    p: Student
    run: string
    member: string
    teacher: boolean
    act: (name: string, d: object) => Promise<unknown>
    refresh: () => Promise<void>
  } = $props()
  const key = $derived(['draft', member, run, p.team ?? ''].join('/'))
  type Draft = {
    body: string
    summary: string
    sources: string
    file_id: string | null
    base: string | null
    event: string
  }
  let draft = $state<Draft>(),
    local = $state(false),
    dirty = $state(false),
    busy = $state(false),
    info = $state(''),
    checked = $state(false)
  let conflict = $derived(!!draft && draft.base !== (works[0]?.id ?? null))
  function load() {
    const w = works[0]
    draft = {
      body: w?.body ?? '',
      summary: w?.summary ?? '',
      sources: w?.sources ?? '',
      file_id: w?.file_id ?? null,
      base: w?.id ?? null,
      event: crypto.randomUUID(),
    }
    dirty = false
  }
  async function remember() {
    try {
      if (local && dirty && draft) {
        await set(key, $state.snapshot(draft))
        info = 'เก็บร่างในเครื่องแล้ว'
      } else await del(key)
    } catch {
      info = 'บันทึกในเครื่องไม่ได้ กรุณาเก็บสำเนา'
    }
  }
  function edit() {
    if (!draft) return
    dirty = true
    draft.event = crypto.randomUUID()
    if (local) queueMicrotask(() => void remember())
  }
  async function save(submit = false) {
    if (busy || !draft || conflict || p.submitted || teacher || (!dirty && !submit)) return
    busy = true
    const before = draft.event
    try {
      const res = await api(
        'lesson',
        { ...draft, run, member, action: submit ? 'submit' : 'draft', checked: submit && checked },
        submit ? crypto.randomUUID() : before,
      )
      draft.base = res.version
      if (before === draft.event) dirty = false
      if (local) await remember()
      info = submit ? 'ส่งแล้ว' : 'บันทึกบนเซิร์ฟเวอร์แล้ว'
      await refresh()
    } catch (e) {
      info = message(e)
      await refresh()
    } finally {
      busy = false
    }
  }
  async function upload(file: File | undefined) {
    if (!file || !draft) return
    try {
      const r = await fetch('/files/' + run + '/new', {
        method: 'POST',
        headers: { 'x-member': member, 'content-type': file.type },
        body: file,
      })
      if (!r.ok) throw Error('ตรวจไฟล์ไม่ผ่าน กรุณาเลือก PNG, JPG หรือ PDF ขนาดไม่เกิน 400 KiB')
      draft.file_id = (await r.json()).id
      edit()
      info = 'แนบไฟล์แล้ว'
    } catch (e) {
      info = message(e)
    }
  }
  onMount(() => {
    if (teacher || p.submitted) return
    load()
    void get<Draft>(key)
      .then((old) => {
        if (old && !dirty) {
          local = true
          draft = old
          dirty = true
          info = 'พบร่างในเครื่อง'
        }
      })
      .catch(() => {})
    const sync = () => void save()
    const timer = setInterval(sync, 30000)
    window.addEventListener('online', sync)
    document.addEventListener('visibilitychange', sync)
    return () => {
      clearInterval(timer)
      window.removeEventListener('online', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  })
</script>

<section class="card stack">
  <h2>C · ตารางปรับสูตร {p.team ?? ''}</h2>
  {#if draft && !teacher && !p.submitted}
    <label>
      <input
        type="checkbox"
        checked={local}
        onchange={(e) => {
          local = e.currentTarget.checked
          void remember()
        }}
      /> เก็บร่างออฟไลน์บนเครื่องส่วนตัวเท่านั้น
    </label>
    <label>ผลงาน<textarea bind:value={draft.body} oninput={edit}></textarea></label>
    <label>สรุปด้วยคำตนเอง<textarea bind:value={draft.summary} oninput={edit}></textarea></label>
    <label>แหล่งอ้างอิง<input bind:value={draft.sources} oninput={edit} /></label>
    <label>
      แนบไฟล์ไม่เกิน 400 KiB<input
        type="file"
        accept=".pdf,.jpeg,.jpg,.png"
        onchange={(e) => upload(e.currentTarget.files?.[0])}
      />
    </label>
    {#if draft.file_id}<button
        class="soft"
        onclick={() => {
          if (draft) {
            draft.file_id = null
            edit()
          }
        }}
      >
        เอาไฟล์ออก
      </button>{/if}
    <label><input type="checkbox" bind:checked /> ตรวจคำตอบครบทุกโจทย์แล้ว</label>
    {#if conflict}
      <p role="alert">มีฉบับใหม่ · {works[0]?.body} · {works[0]?.summary} · {works[0]?.sources}</p>
      <div class="row">
        <button
          onclick={() => {
            if (draft) {
              draft.base = works[0]?.id ?? null
              edit()
            }
          }}
        >
          ใช้ร่างนี้สร้างรุ่นถัดไป
        </button><button
          class="soft"
          onclick={() => {
            load()
            void remember()
          }}
        >
          โหลดฉบับเซิร์ฟเวอร์
        </button>
      </div>
    {:else}
      <div class="row">
        <button class="soft" disabled={busy} onclick={() => save()}>บันทึกร่าง</button>
        <button disabled={busy || !checked} onclick={() => save(true)}>ส่งชิ้นงาน</button>
      </div>
    {/if}
  {/if}
  <p role="status">{info}</p>
  {#each works as w, i}
    <details open={i === 0 && !!p.submitted}>
      <summary>รุ่น {w.id} · {w.status}</summary>
      <p class="whitespace-pre-wrap">{w.body}</p>
      <p>{w.summary}</p>
      <p>{w.sources}</p>
      {#if w.file_id}<a class="btn" download href={'/files/' + run + '/' + w.file_id}>
          ดาวน์โหลดไฟล์
        </a>{/if}
      {#if !teacher && !p.submitted && !dirty}<button
          class="soft"
          onclick={async () => {
            if (await act('restore', { member, from: w.id, base: works[0].id })) load()
          }}
        >
          กู้เป็นรุ่นใหม่
        </button>{/if}
    </details>
  {/each}
  <p>W · {p.w}</p>
  {#if p.learned}<p>L · {p.learned}</p>{:else if !teacher}
    <Task label="บันทึก L" fields={{ text: 'ฉันเรียนรู้อะไร' }} submit={(d) => act('L', { member, ...d })} />
  {/if}
</section>
