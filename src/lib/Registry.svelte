<script lang="ts">
  import { onMount } from 'svelte'
  import { api, message } from './api'
  import Task from './Task.svelte'
  let { run }: { run?: string } = $props()
  type Item = {
    id: string
    batch_id: string
    student_code: string
    item_code: string
    score: string
    version: number
    status: string
    receipt: string
  }
  let split = $state(false),
    places = $state(2),
    fields = $state([
      { code: 'OUTCOME-03', max: 20 },
      { code: 'O2', max: 8 },
    ])
  let info = $state(''),
    batch = $state(''),
    status = $state<Record<string, string>>({}),
    items = $state<Item[]>([])
  let preview = $state<{
    lines: { student: string; version: number; code: string; raw: string; score: string }[]
    digest: string
    waiting: string[]
  }>()
  let mapping = $derived({ fields: fields.slice(0, split ? 2 : 1), places })
  let reviewed = $state(''),
    key = $state('')
  async function handle(fn: () => Promise<void>) {
    info = ''
    try {
      await fn()
      return true
    } catch (e) {
      info = message(e)
      return false
    }
  }
  async function load() {
    items = await api('items')
  }
  onMount(() => {
    if (!run) void handle(load)
  })
  async function download(id: string) {
    const res = await api('download', { id })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([res.csv], { type: 'text/csv;charset=utf-8' }))
    a.download = 'macro-' + id + '.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  }
</script>

<details class="card stack">
  <summary class="font-bold">ทะเบียน · {run ? 'ส่งออกผล' : 'ตรวจยอดรายคน'}</summary>
  {#if run}
    <label>
      <input
        type="checkbox"
        checked={split}
        onchange={(e) => {
          split = e.currentTarget.checked
          fields[0] = split ? { code: 'O1', max: 12 } : { code: 'OUTCOME-03', max: 20 }
        }}
      /> แยก O1 และ O2
    </label>
    {#each mapping.fields as _, i}<div class="grid grid-cols-2 gap-2">
        <label>รหัสช่องที่ {i + 1}<input bind:value={fields[i].code} /></label><label>
          เต็ม<input type="number" bind:value={fields[i].max} />
        </label>
      </div>{/each}
    <label>ทศนิยม<input type="number" min="0" max="4" bind:value={places} /></label>
    <button
      onclick={() =>
        handle(async () => {
          const snap = JSON.stringify(mapping)
          preview = await api('previewExport', { run, mapping })
          reviewed = snap
          key = crypto.randomUUID()
        })}
    >
      พรีวิวคะแนน
    </button>
    {#if preview && reviewed === JSON.stringify(mapping)}
      {#each preview.lines as l}<p>
          {l.student} · รุ่น {l.version} · {l.code} · {l.raw}% → {l.score}
        </p>{/each}
      <p>ยังไม่พร้อมหรือส่งแล้ว · {preview.waiting.join(', ')}</p>
      <button
        disabled={!preview.lines.length}
        onclick={() =>
          handle(async () => {
            batch = (await api('export', { run, mapping, digest: preview?.digest }, key)).id
            preview = undefined
          })}
      >
        ยืนยันชุดส่งออก
      </button>
    {/if}
    {#if batch}<button onclick={() => handle(() => download(batch))}>
        ดาวน์โหลด CSV ชุด {batch}
      </button>{/if}
  {:else}
    {#each items as item (item.id)}
      <div class="stack border-t border-black/10 pt-4">
        <p>
          {item.student_code} · รุ่น {item.version} · {item.item_code} · {item.score} · {item.status}
          {item.receipt ?? ''}
        </p>
        <button class="soft" onclick={() => handle(() => download(item.batch_id))}>
          ดาวน์โหลดชุด {item.batch_id}
        </button>
        {#if ['UNKNOWN', 'PENDING'].includes(item.status)}
          <label>
            สถานะปลายทาง<select bind:value={status[item.id]}>
              <option>UNKNOWN</option><option>ACCEPTED</option><option>REJECTED</option>
            </select>
          </label>
          <Task
            label="ยืนยันตรวจยอด"
            fields={{ receipt: 'เลขอ้างอิงหรือรายละเอียดตรวจยอด' }}
            submit={(d) =>
              handle(async () => {
                await api('reconcile', { id: item.id, status: status[item.id] ?? 'UNKNOWN', ...d })
                await load()
              })}
          />
        {/if}
      </div>
    {/each}
  {/if}
  <p role="alert">{info}</p>
</details>
