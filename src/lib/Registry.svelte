<script lang="ts">
  import { onMount } from 'svelte'
  import { api, message } from './api'

  import * as Card from '$lib/components/ui/card'
  import * as Select from '$lib/components/ui/native-select'
  import * as Field from '$lib/components/ui/field'
  import * as Table from '$lib/components/ui/table'
  import { Button } from '$lib/components/ui/button'
  import { Checkbox } from '$lib/components/ui/checkbox'
  import { Input } from '$lib/components/ui/input'
  import { Badge } from '$lib/components/ui/badge'
  import Grid from './office/Grid.svelte'
  import { toast } from 'svelte-sonner'
  let busy = $state(false)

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
    if (busy) return false
    busy = true
    info = ''
    try {
      await fn()
      return true
    } catch (e) {
      info = message(e)
      return false
    } finally {
      busy = false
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

{#if run}
  <details class="card stack">
    <summary class="font-bold">ทะเบียน · ส่งออกผล</summary>
    <Field.Group class="gap-4">
      <Field.Field orientation="horizontal">
        <Checkbox
          id="split"
          checked={split}
          onCheckedChange={(value) => {
            split = value
            fields[0] = split ? { code: 'O1', max: 12 } : { code: 'OUTCOME-03', max: 20 }
          }}
        />
        <Field.Label for="split">แยก O1 และ O2</Field.Label>
      </Field.Field>
      {#each mapping.fields as _, i}
        <div class="grid grid-cols-2 gap-4">
          <Field.Field>
            <Field.Label for="code-{i}">รหัสช่องที่ {i + 1}</Field.Label><Input
              id="code-{i}"
              bind:value={fields[i].code}
            />
          </Field.Field>
          <Field.Field>
            <Field.Label for="max-{i}">เต็ม</Field.Label><Input
              id="max-{i}"
              type="number"
              bind:value={fields[i].max}
            />
          </Field.Field>
        </div>
      {/each}
      <Field.Field>
        <Field.Label for="places">ทศนิยม</Field.Label><Input
          id="places"
          type="number"
          min="0"
          max="4"
          bind:value={places}
        />
      </Field.Field>
    </Field.Group>
    <Button
      disabled={busy}
      onclick={() =>
        handle(async () => {
          const snap = JSON.stringify(mapping)
          preview = await api('previewExport', { run, mapping })
          reviewed = snap
          key = crypto.randomUUID()
        })}
    >
      พรีวิวคะแนน
    </Button>
    {#if preview && reviewed === JSON.stringify(mapping)}
      {#each preview.lines as l}<p>
          {l.student} · รุ่น {l.version} · {l.code} · {l.raw}% → {l.score}
        </p>{/each}
      <p>ยังไม่พร้อมหรือส่งแล้ว · {preview.waiting.join(', ')}</p>
      <Button
        disabled={busy || !preview.lines.length}
        onclick={() =>
          handle(async () => {
            batch = (await api('export', { run, mapping, digest: preview?.digest }, key)).id
            preview = undefined
          })}
      >
        ยืนยันชุดส่งออก
      </Button>
    {/if}
    {#if batch}<Button disabled={busy} onclick={() => handle(() => download(batch))}>
        ดาวน์โหลด CSV ชุด {batch}
      </Button>{/if}
  </details>
{:else}
  <Card.Root>
    <Card.Header>
      <Card.Title>ตรวจยอดรายคน</Card.Title>
      <Card.Description>ตรวจสอบคะแนนกับไฟล์ชุดส่งออก แล้วบันทึกสถานะที่ระบบปลายทางแจ้งกลับ</Card.Description>
    </Card.Header>
    <Card.Content>
      <Grid
        rows={items}
        label="ผลส่งออก"
        headers={['ผู้เรียน', 'คะแนน', 'สถานะ', 'ตรวจยอด']}
        search={(r) => [r.student_code, r.item_code, r.batch_id, r.receipt].join(' ')}
        group={(r) => r.status}
        empty={busy ? 'กำลังโหลดข้อมูล' : 'ยังไม่มีชุดส่งออก'}
      >
        {#snippet children(item)}
          <Table.Cell>
            <p>{item.student_code} · รุ่น {item.version}</p>
            <Button
              variant="link"
              size="sm"
              disabled={busy}
              onclick={() => handle(() => download(item.batch_id))}
            >
              ดาวน์โหลดชุด {item.batch_id}
            </Button>
          </Table.Cell>
          <Table.Cell>
            {item.item_code}
            <p class="font-semibold">{item.score}</p>
          </Table.Cell>
          <Table.Cell>
            <Badge variant={item.status === 'ACCEPTED' ? 'secondary' : 'outline'}>{item.status}</Badge>
          </Table.Cell>
          <Table.Cell class="whitespace-normal">
            {#if ['UNKNOWN', 'PENDING'].includes(item.status)}
              <form
                class="min-w-56"
                onsubmit={(e) => {
                  e.preventDefault()
                  const receipt = new FormData(e.currentTarget).get('receipt')
                  void handle(async () => {
                    await api('reconcile', {
                      id: item.id,
                      status: status[item.id] ?? 'UNKNOWN',
                      receipt,
                    })
                    await load()
                    toast.success('บันทึกผลตรวจยอดแล้ว')
                  })
                }}
              >
                <Field.Group class="gap-3">
                  <Field.Field>
                    <Field.Label for="status-{item.id}">สถานะปลายทาง</Field.Label>
                    <Select.Root
                      id="status-{item.id}"
                      value={status[item.id] ?? 'UNKNOWN'}
                      onchange={(e) => (status[item.id] = e.currentTarget.value)}
                    >
                      {#each ['UNKNOWN', 'ACCEPTED', 'REJECTED'] as state}<Select.Option value={state}>
                          {state}
                        </Select.Option>{/each}
                    </Select.Root>
                  </Field.Field>
                  <Field.Field>
                    <Field.Label for="receipt-{item.id}">เลขอ้างอิงหรือรายละเอียดตรวจยอด</Field.Label>
                    <Input id="receipt-{item.id}" name="receipt" required maxlength={255} />
                  </Field.Field>
                  <Button type="submit" disabled={busy}>ยืนยันตรวจยอด</Button>
                </Field.Group>
              </form>
            {:else}{item.receipt ?? '–'}{/if}
          </Table.Cell>
        {/snippet}
      </Grid>
    </Card.Content>
  </Card.Root>
{/if}
{#if info}<p role="alert">{info}</p>{/if}
