<script lang="ts">
  import { Button } from '$lib/components/ui/button'
  import { Input } from '$lib/components/ui/input'
  import * as Dialog from '$lib/components/ui/dialog'
  import { Library, Search } from '@lucide/svelte'
  import { toast } from 'svelte-sonner'
  import { api, message } from '$lib/api'
  import type { Paper, Question } from '$lib/design'
  let { paper = $bindable() }: { paper: Paper } = $props()
  let open = $state(false),
    busy = $state(false),
    search = $state(''),
    query = $state(''),
    more = $state(false),
    info = $state('')
  let items = $state<{ id: string; question: Question }[]>([])
  async function run(fn: () => Promise<void>) {
    if (busy) return
    busy = true
    info = ''
    try {
      await fn()
    } catch (e) {
      info = message(e)
    } finally {
      busy = false
    }
  }
  export function save(question: Question) {
    return run(async () => {
      await api('bank', { action: 'save', question })
      toast.success('บันทึกเข้าคลังแล้ว')
    })
  }
  async function load(next = false) {
    if (!next) query = search
    const result = await api('bank', {
      action: 'list',
      search: query,
      before: next ? items.at(-1)?.id : undefined,
    })
    items = next ? [...items, ...result.items] : result.items
    more = result.more
  }
  function copy(q: Question) {
    if (paper.questions.length >= 30) return
    paper.questions.push($state.snapshot(q))
    open = false
    toast.success('เพิ่มเป็นข้อ ' + paper.questions.length + ' แล้ว')
  }
</script>

<div>
  <Button
    variant="outline"
    disabled={busy}
    onclick={() => {
      open = true
      items = []
      more = false
      void run(() => load())
    }}
  >
    <Library />คลังข้อสอบของฉัน
  </Button>
  {#if !open && info}<p role="alert">{info}</p>{/if}
</div>
<Dialog.Root bind:open>
  <Dialog.Content class="max-h-[88dvh] grid-cols-1 overflow-y-auto sm:max-w-xl">
    <Dialog.Header>
      <Dialog.Title>คลังข้อสอบของฉัน</Dialog.Title>
      <Dialog.Description>
        เลือกข้อเพื่อคัดลอกลงในชุดนี้ การแก้ไขสำเนาหรือนำข้อออกจากคลังจะไม่กระทบชุดเดิม
      </Dialog.Description>
    </Dialog.Header>
    <div class="flex min-w-0 gap-2">
      <Input
        aria-label="ค้นหาโจทย์"
        placeholder="ค้นหาจากข้อความโจทย์"
        maxlength={120}
        bind:value={search}
        onkeydown={(e) => {
          if (e.key === 'Enter') void run(() => load())
        }}
      />
      <Button disabled={busy} onclick={() => run(() => load())}><Search />ค้นหา</Button>
    </div>
    <p role="status">
      {busy
        ? 'กำลังโหลด…'
        : info ||
          (!items.length
            ? 'ไม่พบข้อสอบ ลองบันทึกข้อจากหน้าสร้างชุดข้อสอบ'
            : 'พบ ' + items.length + ' ข้อ' + (more ? ' ขึ้นไป' : ''))}
    </p>
    {#each items as item (item.id)}
      {const q = $derived(item.question)}
      <article class="min-w-0 space-y-2 rounded-xl border p-4 [overflow-wrap:anywhere]">
        <p class="text-sm text-muted-foreground">
          {{ choice: 'เลือกคำตอบเดียว', boolean: 'ถูกหรือผิด', short: 'ตอบสั้น' }[q.kind]} · {q.points} คะแนน
        </p>
        <h3>{q.prompt}</h3>
        <details>
          <summary class="cursor-pointer text-sm font-semibold text-primary">ตรวจรายละเอียด</summary>
          {#if q.kind === 'choice'}{#each q.options as value, j}<p>
                {j + 1}. {value}
                {q.key === j ? '(เฉลย)' : ''}
              </p>{/each}
          {:else if q.kind === 'boolean'}<p>เฉลย · {q.key ? 'ถูก' : 'ผิด'}</p>
          {:else}<p>แนวตรวจ · {q.rubric}</p>{/if}
        </details>
        <div class="flex flex-wrap gap-2">
          <Button disabled={busy || paper.questions.length >= 30} onclick={() => copy(q)}>
            เพิ่มลงชุดนี้
          </Button>
          <Button
            variant="ghost"
            disabled={busy}
            onclick={() =>
              run(async () => {
                await api('bank', { action: 'archive', id: item.id })
                await load()
              })}
          >
            นำออกจากคลัง
          </Button>
        </div>
      </article>
    {/each}
    {#if more}<Button variant="outline" disabled={busy} onclick={() => run(() => load(true))}>
        ดูเพิ่มเติม
      </Button>{/if}
  </Dialog.Content>
</Dialog.Root>
