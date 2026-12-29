<script lang="ts">
  import { onMount } from 'svelte'
  import * as Card from '$lib/components/ui/card'
  import * as Table from '$lib/components/ui/table'
  import Form from './Form.svelte'
  import Confirm from './Confirm.svelte'
  import Grid from '../Grid.svelte'
  import { api, message } from '$lib/api'
  import type { Room } from '../types'
  let { rooms, refresh }: { rooms: Room[]; refresh: () => Promise<void> } = $props()
  type Teacher = { id: string; login: string; display_name: string }
  type Grant = {
    teacher: string
    room: string
    login: string
    display_name: string
    active: number
    is_lead: number
    can_confirm: number
    can_export: number
  }
  let data = $state<{ teachers: Teacher[]; grants: Grant[] }>(),
    error = $state('')
  const options = $derived(
    rooms.map((r) => ({ id: r.id, label: [r.term_code, r.offering_code, r.class_code].join(' · ') })),
  )
  function label(id: string) {
    return options.find((x) => x.id === id)?.label ?? id
  }
  async function load() {
    data = await api('teaching', { action: 'list' })
  }
  async function save(v: object) {
    await api('teaching', v)
    await load()
    await refresh()
  }
  onMount(() => {
    void load().catch((e) => (error = message(e)))
  })
</script>

{#if error}<p role="alert">{error}</p>{:else if data}
  <Form
    title="มอบหมายหรือแก้สิทธิ์"
    description="เลือกสิทธิ์ทั้งหมดที่ต้องการให้ใหม่ ห้องหนึ่งมีครูหลักได้หนึ่งคน หากเปลี่ยนคน ให้ปรับครูเดิมเป็นครูร่วมก่อน การแก้สิทธิ์จะปิดเซสชันของครู"
    fields={[
      { key: 'room', label: 'ห้องที่จะมอบหมาย', options },
      {
        key: 'teacher',
        label: 'บัญชีครู',
        options: data.teachers.map((t) => ({ id: t.id, label: t.display_name + ' · ' + t.login })),
      },
    ]}
    submit="บันทึกสิทธิ์ครู"
    save={(v) =>
      save({
        action: 'assign',
        teacher: v.teacher,
        room: v.room,
        lead: !!v.lead,
        confirm: !!v.confirm,
        export: !!v.export,
      })}
  >
    {#each [['lead', 'ครูหลัก'], ['confirm', 'รับรองคะแนน'], ['export', 'ส่งออกคะแนน']] as [key, text]}<label
        data-slot="field-label"
        class="flex items-center gap-2 font-semibold"
      >
        <input class="size-5" type="checkbox" name={key} />{text}
      </label>{/each}
  </Form>
  <Card.Root>
    <Card.Header><Card.Title>การสอนรายห้อง</Card.Title></Card.Header><Card.Content>
      <Grid
        rows={data.grants}
        label="การมอบหมาย"
        headers={['ห้อง', 'ครู', 'หน้าที่', 'รับรอง', 'ส่งออก', 'จัดการ']}
        search={(x) => [x.login, x.display_name, label(x.room)].join(' ')}
        group={(x) => label(x.room)}
      >
        {#snippet children(g)}
          <Table.Cell>{label(g.room)}</Table.Cell><Table.Cell>
            {g.display_name} · {g.login}{!g.active ? ' (ระงับ)' : ''}
          </Table.Cell><Table.Cell>{g.is_lead ? 'ครูหลัก' : 'ครูร่วม'}</Table.Cell><Table.Cell>
            {g.can_confirm ? 'ได้' : 'ไม่ได้'}
          </Table.Cell><Table.Cell>{g.can_export ? 'ได้' : 'ไม่ได้'}</Table.Cell><Table.Cell>
            <Confirm
              label="ถอนสิทธิ์"
              detail={g.login + ' · ' + label(g.room) + ' การถอนจะปิดเซสชันครูและเก็บผลการเรียนเดิมไว้'}
              save={() => save({ action: 'revoke', room: g.room, teacher: g.teacher })}
            />
          </Table.Cell>
        {/snippet}
      </Grid>
    </Card.Content>
  </Card.Root>
{/if}
