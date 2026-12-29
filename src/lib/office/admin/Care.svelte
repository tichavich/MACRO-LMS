<script lang="ts">
  import { onMount } from 'svelte'
  import * as Card from '$lib/components/ui/card'
  import * as Table from '$lib/components/ui/table'
  import Form from './Form.svelte'
  import Confirm from './Confirm.svelte'
  import Grid from '../Grid.svelte'
  import { api, message } from '$lib/api'
  let { calendar }: { calendar: boolean } = $props()
  type Person = { id: string; role: string; display_name: string; code: string }
  type Link = { id: string; guardian: string; student: string; login: string; student_code: string }
  type Closure = { id: string; day: string; reason: string }
  let data = $state<{ people: Person[]; links: Link[] }>(),
    days = $state<Closure[]>(),
    error = $state('')
  function options(role: string) {
    return (
      data?.people
        .filter((p) => p.role === role)
        .map((p) => ({ id: p.id, label: p.display_name + ' · ' + p.code })) ?? []
    )
  }
  async function load() {
    if (calendar) days = await api('calendar', { action: 'list' })
    else data = await api('families', { action: 'list' })
  }
  async function save(action: string, v: object) {
    await api(calendar ? 'calendar' : 'families', { action, ...v })
    await load()
  }
  onMount(() => {
    void load().catch((e) => (error = message(e)))
  })
</script>

{#if error}<p role="alert">{error}</p>{:else if days}
  <Form
    title="เพิ่มวันหยุด"
    description="ระบบไม่นับเสาร์ อาทิตย์ และวันหยุดโรงเรียนในการแจ้งเตือนครู กรุณากำหนดล่วงหน้า การเปลี่ยนปฏิทินจะไม่คำนวณวันเรียนย้อนหลัง"
    fields={[
      { key: 'day', label: 'วันที่หยุด', date: true },
      { key: 'reason', label: 'เหตุผลที่หยุด' },
    ]}
    submit="บันทึกวันหยุด"
    save={(v) => save('close', v)}
  />
  <Card.Root>
    <Card.Header><Card.Title>วันหยุดโรงเรียน</Card.Title></Card.Header><Card.Content>
      <Grid
        rows={days}
        label="วันหยุด"
        headers={['วันที่', 'เหตุผล', 'จัดการ']}
        search={(x) => x.day + ' ' + x.reason}
      >
        {#snippet children(d)}<Table.Cell>{d.day}</Table.Cell><Table.Cell>
            {d.reason}
          </Table.Cell><Table.Cell>
            <Confirm
              label="ยกเลิกวันหยุด"
              detail={d.day + ' · ' + d.reason}
              save={() => save('remove', { id: d.id })}
            />
          </Table.Cell>{/snippet}
      </Grid>
    </Card.Content>
  </Card.Root>
{:else if data}
  <Form
    title="เชื่อมผู้ปกครองกับนักเรียน"
    description="ตรวจเอกสารตามแนวทางของโรงเรียน ผู้ปกครองเห็นเฉพาะชื่อนักเรียนที่เชื่อมแล้ว"
    fields={[
      { key: 'guardian', label: 'บัญชีผู้ปกครอง', options: options('GUARDIAN') },
      { key: 'student', label: 'นักเรียนในความดูแล', options: options('STUDENT') },
    ]}
    submit="บันทึกความสัมพันธ์"
    save={(v) => save('link', { ...v, verified: !!v.verified })}
  >
    <label data-slot="field-label" class="flex items-center gap-2 font-semibold">
      <input type="checkbox" name="verified" required class="size-5" />ตรวจตัวตนและความสัมพันธ์แล้ว
    </label>
  </Form>
  <Card.Root>
    <Card.Header><Card.Title>ความสัมพันธ์ที่ยืนยันแล้ว</Card.Title></Card.Header><Card.Content>
      <Grid
        rows={data.links}
        label="ความสัมพันธ์"
        headers={['ผู้ปกครอง', 'นักเรียน', 'จัดการ']}
        search={(x) => [x.login, x.guardian, x.student, x.student_code].join(' ')}
      >
        {#snippet children(l)}<Table.Cell>{l.guardian} · {l.login}</Table.Cell><Table.Cell>
            {l.student} · {l.student_code}
          </Table.Cell><Table.Cell>
            <Confirm
              label="ถอนความสัมพันธ์"
              detail={l.login + ' · ' + l.student_code + ' ผู้ปกครองจะต้องเข้าสู่ระบบใหม่'}
              save={() => save('unlink', { id: l.id })}
            />
          </Table.Cell>{/snippet}
      </Grid>
    </Card.Content>
  </Card.Root>
{/if}
