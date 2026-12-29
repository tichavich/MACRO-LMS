<script lang="ts">
  import { onMount } from 'svelte'
  import * as Card from '$lib/components/ui/card'
  import * as Table from '$lib/components/ui/table'
  import { Badge } from '$lib/components/ui/badge'
  import Form from './Form.svelte'
  import Confirm from './Confirm.svelte'
  import Grid from '../Grid.svelte'
  import { api, message } from '$lib/api'
  import type { Room } from '../types'
  let { refresh }: { refresh: () => Promise<void> } = $props()
  type Item = { kind: 'TERM' | 'SUBJECT'; code: string; name: string; school_year: number | null }
  let data = $state<{ name: string; code: string; items: Item[]; rooms: Room[] }>(),
    error = $state('')
  function options(kind: Item['kind']) {
    return (
      data?.items
        .filter((i) => i.kind === kind)
        .map((i) => ({ id: i.code, label: i.code + ' · ' + i.name })) ?? []
    )
  }
  async function load() {
    data = await api('school', { action: 'read' })
  }
  async function save(action: string, v: object) {
    await api('school', { ...v, action })
    await load()
    await refresh()
  }
  onMount(() => {
    void load().catch((e) => (error = message(e)))
  })
</script>

{#if error}<p role="alert">{error}</p>{:else if data}
  <Form
    title={'ข้อมูลโรงเรียน · ' + data.code}
    fields={[{ key: 'name', label: 'ชื่อโรงเรียน', value: data.name }]}
    submit="บันทึกชื่อโรงเรียน"
    save={(v) => save('rename', v)}
  />
  <div class="grid gap-5 xl:grid-cols-3">
    <Form
      title="ภาคเรียน"
      description="ใช้รหัสเดิมเพื่อปรับชื่อหรือปีการศึกษา"
      fields={[
        { key: 'year', label: 'ปีการศึกษา', hint: '2569' },
        { key: 'code', label: 'รหัสภาคเรียน', hint: '2569-1' },
        { key: 'name', label: 'ชื่อภาคเรียน', hint: 'ภาคเรียนที่ 1' },
      ]}
      submit="บันทึกภาคเรียน"
      save={(v) => save('term', { ...v, year: Number(v.year) })}
    />
    <Form
      title="รายวิชา"
      description="ใช้รหัสเดิมเพื่อปรับชื่อรายวิชา"
      fields={[
        { key: 'code', label: 'รหัสรายวิชา', hint: 'MATH101' },
        { key: 'name', label: 'ชื่อรายวิชา' },
      ]}
      submit="บันทึกรายวิชา"
      save={(v) => save('subject', v)}
    />
    <Form
      title="ห้องเรียน"
      description="ใช้รหัสเดียวกับไฟล์รายชื่อ CSV"
      fields={[
        { key: 'term', label: 'ภาคเรียน', options: options('TERM') },
        { key: 'subject', label: 'รายวิชา', options: options('SUBJECT') },
        { key: 'code', label: 'รหัสห้อง', hint: 'M1-2' },
      ]}
      submit="สร้างห้องเรียน"
      save={(v) => save('room', v)}
    />
  </div>
  <Card.Root>
    <Card.Header><Card.Title>ภาคเรียนและรายวิชา</Card.Title></Card.Header>
    <Card.Content>
      <div class="flex flex-wrap gap-2">
        {#each data.items as i}<Badge variant="secondary">
            {i.school_year ?? ''}
            {i.code} · {i.name}
          </Badge>{:else}เริ่มด้วยการบันทึกภาคเรียนและรายวิชา{/each}
      </div>
    </Card.Content>
  </Card.Root>
  <Card.Root>
    <Card.Header><Card.Title>ห้องในระบบ</Card.Title></Card.Header>
    <Card.Content>
      <Grid
        rows={data.rooms}
        label="ห้องที่ตั้งค่า"
        headers={['ภาคเรียน', 'วิชา', 'ห้อง', 'จัดการ']}
        group={(r) => r.term_code}
        search={(r) => [r.term_code, r.offering_code, r.class_code].join(' ')}
      >
        {#snippet children(r)}
          <Table.Cell>{r.term_code}</Table.Cell><Table.Cell>{r.offering_code}</Table.Cell><Table.Cell>
            {r.class_code}
          </Table.Cell>
          <Table.Cell>
            <Confirm
              label="ลบห้อง"
              detail={'ลบ ' +
                r.term_code +
                ' · ' +
                r.offering_code +
                ' · ' +
                r.class_code +
                ' ได้เฉพาะห้องที่ยังไม่เคยใช้งาน'}
              save={() => save('removeRoom', { id: r.id })}
            />
          </Table.Cell>
        {/snippet}
      </Grid>
    </Card.Content>
  </Card.Root>
{/if}
