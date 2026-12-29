<script lang="ts">
  import * as Field from '$lib/components/ui/field'
  import * as Table from '$lib/components/ui/table'
  import * as Card from '$lib/components/ui/card'
  import { Input } from '$lib/components/ui/input'
  import { Textarea } from '$lib/components/ui/textarea'
  import { Button } from '$lib/components/ui/button'
  import { Badge } from '$lib/components/ui/badge'
  import { toast } from 'svelte-sonner'
  import Grid from './Grid.svelte'
  import { api, message } from '$lib/api'
  let { refresh }: { refresh: () => Promise<void> } = $props()
  let csv = $state(''),
    busy = $state(false),
    error = $state(''),
    file = $state<HTMLInputElement | null>(null)
  let preview = $state<{ id: string; entries: { student: string; name: string; active: boolean }[] }>()
  function clear() {
    preview = undefined
    error = ''
  }
  async function perform(fn: () => Promise<void>) {
    if (busy) return
    busy = true
    error = ''
    try {
      await fn()
    } catch (e) {
      error = message(e)
    } finally {
      busy = false
    }
  }
</script>

<Card.Root>
  <Card.Header>
    <Card.Title>ข้อมูลผู้เรียน</Card.Title>
    <Card.Description>
      เลือกไฟล์หรือวางข้อมูล CSV พร้อมหัวตาราง รองรับ 1–1,000 แถว ระบุ ACTIVE เพื่อเข้าเรียน หรือ INACTIVE เพื่อถอน
    </Card.Description>
  </Card.Header>
  <Card.Content>
    <Field.Group>
      <Field.Field data-disabled={busy}>
        <Field.Label for="csv-file">ไฟล์ CSV</Field.Label>
        <Input
          type="file"
          id="csv-file"
          bind:ref={file}
          accept=".csv"
          disabled={busy}
          onchange={(e) => {
            const input = e.currentTarget.files?.[0]
            clear()
            void perform(async () => {
              csv = (await input?.text()) ?? ''
            })
          }}
        />
      </Field.Field>
      <Field.Field data-disabled={busy} data-invalid={!!error}>
        <Field.Label for="csv">เนื้อหา CSV</Field.Label>
        <Textarea
          id="csv"
          rows={6}
          bind:value={csv}
          disabled={busy}
          aria-invalid={!!error}
          oninput={() => {
            clear()
            if (file) file.value = ''
          }}
        />
        <Field.Description>
          school_code,term_code,offering_code,class_code,student_code,display_name,enrollment_status
        </Field.Description>
      </Field.Field>
      {#if error}<p role="alert">{error}</p>{/if}
    </Field.Group>
  </Card.Content>
  <Card.Footer>
    <Button
      disabled={busy || !csv.trim()}
      onclick={() =>
        perform(async () => {
          preview = await api('preview', { csv })
        })}
    >
      ตรวจข้อมูล
    </Button>
  </Card.Footer>
</Card.Root>
{#if preview}
  <Card.Root>
    <Card.Header>
      <Card.Title>ตรวจสอบก่อนนำเข้า</Card.Title><Card.Description>
        ตรวจสอบรายการเข้าเรียนและถอนให้ครบทุกหน้าก่อนยืนยัน
      </Card.Description>
    </Card.Header>
    <Card.Content>
      <Grid
        rows={preview.entries}
        label="รายการนำเข้า"
        headers={['รหัส', 'ชื่อผู้เรียน', 'สถานะ']}
        search={(r) => r.student + ' ' + r.name}
        group={(r) => (r.active ? 'เข้าเรียน' : 'ถอน')}
      >
        {#snippet children(r)}<Table.Cell>{r.student}</Table.Cell><Table.Cell>
            {r.name}
          </Table.Cell><Table.Cell>
            <Badge variant={r.active ? 'secondary' : 'destructive'}>
              {r.active ? 'เข้าเรียน' : 'ถอน'}
            </Badge>
          </Table.Cell>{/snippet}
      </Grid>
    </Card.Content>
    <Card.Footer>
      <Button
        disabled={busy}
        onclick={() =>
          perform(async () => {
            await api('import', { id: preview?.id })
            clear()
            csv = ''
            if (file) file.value = ''
            toast.success('นำเข้าสำเร็จ')
            await refresh()
          })}
      >
        ยืนยันนำเข้า
      </Button>
    </Card.Footer>
  </Card.Root>
{/if}
