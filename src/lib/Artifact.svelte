<script lang="ts">
  import { onMount } from 'svelte'
  import { del } from 'idb-keyval'
  import { draftKey, recoverDraft, storeDraft, type Draft } from './draft'
  import { message, api } from './api'
  import type { Student, Work } from './lesson'
  import Task from './Task.svelte'
  let {
    assignment,
    works,
    p,
    run,
    member,
    teacher,
    act,
    refresh,
  }: {
    assignment?: { title: string; instruction: string }
    works: Work[]
    p: Student
    run: string
    member: string
    teacher: boolean
    act: (name: string, d: object) => Promise<unknown>
    refresh: () => Promise<void>
  } = $props()
  const key = $derived(['draft', member, run, p.team ?? ''].join('/'))
  let secret = $state<CryptoKey>(),
    writes = Promise.resolve()
  let draft = $state<Draft>(),
    online = $state(true),
    stored = $state(''),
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
  function remember() {
    const name = key,
      cryptoKey = secret,
      copy = local && dirty && draft ? $state.snapshot(draft) : null
    // Serialize encryption and deletion so slower previous edits cannot overwrite a new one.
    writes = writes
      .then(async () => {
        if (copy && cryptoKey) {
          await storeDraft(name, cryptoKey, copy)
          stored = copy.event
          if (copy.event === draft?.event && dirty) info = 'เก็บร่างในเครื่องแล้ว'
        } else {
          await del(name)
          stored = ''
          info = 'ลบร่างในเครื่องแล้ว'
        }
      })
      .catch(() => {
        info = 'จัดการร่างในเครื่องไม่ได้ กรุณาตรวจพื้นที่จัดเก็บ'
      })
    return writes
  }
  function edit() {
    if (!draft) return
    dirty = true
    info = ''
    draft.event = crypto.randomUUID()
    if (local) queueMicrotask(() => void remember())
  }
  async function save(submit = false) {
    if (!online || busy || !draft || conflict || p.submitted || teacher || (!dirty && !submit)) return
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
      if (!dirty) info = submit ? 'ส่งแล้ว' : 'บันทึกบนเซิร์ฟเวอร์แล้ว'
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
      const ext = file.name.split('.').pop()?.toLowerCase()
      if (
        !ext ||
        !file.name.includes('.') ||
        !['application/pdf:pdf', 'image/png:png', 'image/jpeg:jpg', 'image/jpeg:jpeg'].includes(
          file.type + ':' + ext,
        )
      )
        throw Error('นามสกุลไฟล์ไม่ตรงกับชนิดไฟล์')
      const r = await fetch('/files/' + run + '/new', {
        method: 'POST',
        headers: { 'x-member': member, 'content-type': file.type, 'x-file-extension': ext },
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
    void draftKey(run, member)
      .then(async (k) => {
        const old = await recoverDraft(key, k)
        secret = k
        if (old && !dirty) {
          local = true
          draft = old
          stored = old.event
          dirty = true
          info = 'พบร่างในเครื่อง'
        }
      })
      .catch(() => {
        info = 'เปิดร่างในเครื่องไม่ได้ กรุณาตรวจการเชื่อมต่อหรือเลือกใช้เครื่องส่วนตัว'
      })
    // Chromium may report connectivity to the outgoing document during navigation.
    // Let pagehide cancel the reconnect before sending anything from that document.
    let retry: ReturnType<typeof setTimeout> | undefined
    function cancel() {
      clearTimeout(retry)
    }
    function sync() {
      cancel()
      online = navigator.onLine
      if (!online || document.hidden || !dirty) return
      const event = draft?.event
      retry = setTimeout(() => {
        if (navigator.onLine && document.visibilityState === 'visible' && event === draft?.event)
          void save()
      }, 300)
    }
    online = navigator.onLine
    const timer = setInterval(sync, 30000)
    window.addEventListener('offline', sync)
    window.addEventListener('online', sync)
    window.addEventListener('pagehide', cancel)
    document.addEventListener('visibilitychange', sync)
    return () => {
      cancel()
      clearInterval(timer)
      window.removeEventListener('offline', sync)
      window.removeEventListener('online', sync)
      window.removeEventListener('pagehide', cancel)
      document.removeEventListener('visibilitychange', sync)
    }
  })
</script>

<section id="stage-C" class="card stack">
  <h2 tabindex="-1">C · {assignment?.title ?? 'ตารางปรับสูตร'} {p.team ?? ''}</h2>
  {#if assignment}<p class="whitespace-pre-wrap">{assignment.instruction}</p>{/if}
  {#if draft && !teacher && !p.submitted}
    <div class="rounded-xl bg-muted p-4" role="status">
      <strong>
        {online ? 'ออนไลน์' : 'ออฟไลน์'} · {busy
          ? 'กำลังบันทึก'
          : conflict
            ? 'ฉบับขัดแย้ง · หยุดซิงก์'
            : dirty
              ? 'รอซิงก์ร่าง'
              : draft.base
                ? 'เซิร์ฟเวอร์รับร่างแล้ว · รุ่น ' + draft.base
                : 'ยังไม่มีร่าง'}
      </strong>
      {#if dirty}
        <p>
          {local && stored === draft.event
            ? 'มีสำเนาล่าสุดในเครื่องแล้ว'
            : 'ยังไม่มีสำเนาล่าสุดในเครื่อง · อย่าปิดหน้านี้'}
        </p>
        {#if !conflict}<p>เมื่อออนไลน์จะซิงก์เฉพาะร่าง กดยืนยันด้วยตนเองเพื่อส่งงาน</p>{/if}
      {/if}
    </div>
    <label>
      <input
        type="checkbox"
        disabled={!secret}
        checked={local}
        onchange={(e) => {
          local = e.currentTarget.checked
          void remember()
        }}
      /> เก็บร่างออฟไลน์บนเครื่องส่วนตัวเท่านั้น
    </label>
    {#if local}
      <p>ร่างเข้ารหัสในเครื่อง ใช้ได้ 24 ชั่วโมงหลังแก้ไขล่าสุด ปิดตัวเลือกเพื่อลบสำเนาในเครื่อง</p>
    {/if}
    <label>ผลงาน<textarea bind:value={draft.body} oninput={edit}></textarea></label>
    <label>สรุปด้วยคำตนเอง<textarea bind:value={draft.summary} oninput={edit}></textarea></label>
    <label>แหล่งอ้างอิง<input bind:value={draft.sources} oninput={edit} /></label>
    <label>
      แนบไฟล์ไม่เกิน 400 KiB<input
        type="file"
        disabled={!online}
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
        <button class="soft" disabled={busy || !online || !dirty} onclick={() => save()}>บันทึกร่าง</button>
        <button disabled={busy || !online || !checked} onclick={() => save(true)}>ส่งชิ้นงาน</button>
      </div>
    {/if}
  {/if}
  {#if !teacher && p.submitted && dirty && draft}
    <details class="soft rounded-xl p-4" open>
      <summary>กลุ่มส่งงานแล้ว · ร่างที่ยังไม่ซิงก์</summary>
      <p>คัดลอกข้อความที่ต้องการเก็บก่อนปิดหน้านี้</p>
      <p>{draft.body}</p>
      <p>{draft.summary}</p>
      <p>{draft.sources}</p>
    </details>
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
