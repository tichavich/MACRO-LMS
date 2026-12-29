<script lang="ts">
  import { onMount } from 'svelte'
  import { Button } from '$lib/components/ui/button'
  import { Badge } from '$lib/components/ui/badge'
  import * as Card from '$lib/components/ui/card'
  import * as Table from '$lib/components/ui/table'
  import { api, message } from '$lib/api'
  import Grid from '../Grid.svelte'
  import { roles } from '../navigation'
  import Form from './Form.svelte'
  import Confirm from './Confirm.svelte'
  let { refresh, history }: { refresh: () => Promise<void>; history: boolean } = $props()
  type Account = {
    id: string
    display_name: string
    login: string
    active: number
    role: string
    shared: number
    status: string
  }
  type Event = { id: string; display_name: string; action: string; object_key: string; stamp: string }
  let accounts = $state<Account[]>([]),
    events = $state<Event[]>([]),
    selected = $state(''),
    error = $state(''),
    secret = $state('')
  const member = $derived(accounts.find((m) => m.id === selected))
  const options = ['TEACHER', 'REGISTRAR', 'ADMIN', 'GUARDIAN'].map((id) => ({ id, label: roles[id] }))
  async function load() {
    if (history) events = await api('members', { action: 'history' })
    else accounts = await api('members', { action: 'list' })
  }
  async function save(action: string, v: Record<string, unknown>) {
    secret = ''
    const result = await api('members', { ...v, action })
    if (result.token) secret = (v.login ?? member?.login) + ' · ' + result.token
    if (action === 'create') selected = ''
    await load()
    await refresh()
  }
  onMount(() => {
    void load().catch((e) => (error = message(e)))
  })
</script>

{#if error}<p role="alert">{error}</p>
{:else if history}
  <Card.Root>
    <Card.Header>
      <Card.Title>ประวัติล่าสุด 500 รายการ</Card.Title><Card.Description>
        เวลามาตรฐาน UTC เฉพาะการดำเนินการในโรงเรียนนี้
      </Card.Description>
    </Card.Header>
    <Card.Content>
      <Grid
        rows={events}
        label="ประวัติ"
        headers={['เวลา UTC', 'ผู้ดำเนินการ', 'การดำเนินการ', 'รหัสรายการ']}
        search={(e) => [e.stamp, e.display_name, e.action, e.object_key].join(' ')}
        group={(e) => e.action}
      >
        {#snippet children(e)}<Table.Cell>{e.stamp}</Table.Cell><Table.Cell>
            {e.display_name}
          </Table.Cell><Table.Cell>{e.action}</Table.Cell><Table.Cell>
            {e.object_key}
          </Table.Cell>{/snippet}
      </Grid>
    </Card.Content>
  </Card.Root>
{:else}
  {#if secret}<Card.Root>
      <Card.Header>
        <Card.Title>รหัสใช้ครั้งเดียวสำหรับ 30 นาที</Card.Title><Card.Description>
          ส่งให้เจ้าของบัญชีเป็นการส่วนตัว แล้วปิดข้อความนี้
        </Card.Description>
      </Card.Header>
      <Card.Content>
        <p role="status" class="select-all break-all font-mono">{secret}</p>
        <Button variant="outline" class="self-start" onclick={() => (secret = '')}>ซ่อนรหัส</Button>
      </Card.Content>
    </Card.Root>{/if}
  <details class="rounded-lg border p-4">
    <summary class="cursor-pointer font-semibold">เชื่อมบัญชีจากโรงเรียนอื่น</summary>
    <Form
      title="ตรวจสอบผู้ให้ความยินยอม"
      description="ตรวจตัวตนและหน้าที่กับเจ้าของบัญชีก่อนยืนยัน"
      fields={[
        { key: 'login', label: 'บัญชีต้นทาง' },
        { key: 'role', label: 'บทบาทที่อนุมัติ', options },
        { key: 'token', label: 'รหัสยินยอม' },
      ]}
      submit="ยืนยันเชื่อมบัญชี"
      save={async (v) => {
        await api('accept', v)
        await load()
        await refresh()
      }}
    />
  </details>
  {#if member}
    {#key member.id}
      <Card.Root>
        <Card.Header>
          <Card.Title>{member.login} · {roles[member.role]}</Card.Title>
          <Card.Description>รหัสสมาชิก {member.id} · การระงับมีผลเฉพาะบทบาทนี้</Card.Description>
        </Card.Header>
        <Card.Content>
          <div class="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onclick={() => {
                selected = ''
                secret = ''
              }}
            >
              กลับรายการ
            </Button>
            <Confirm
              label={member.active ? 'ระงับสิทธิ์' : 'คืนสิทธิ์'}
              danger={!!member.active}
              detail={member.display_name + ' · ' + roles[member.role]}
              save={() => save('status', { id: selected, active: !member?.active })}
            />
            {#if member.active && !member.shared}
              <Confirm
                label={member.status === 'INVITED' ? 'ออกรหัสใหม่' : 'กู้บัญชี'}
                danger={false}
                detail="ตรวจตัวตนผู้รับก่อนยืนยัน รหัสเดิมจะใช้ไม่ได้"
                save={() => save('invite', { id: selected })}
              />
            {/if}
          </div>
        </Card.Content>
      </Card.Root>
      <div class="grid gap-5 lg:grid-cols-2">
        <Form
          title="แก้ชื่อสมาชิก"
          fields={[{ key: 'name', label: 'ชื่อที่แสดง', value: member.display_name }]}
          submit="บันทึกชื่อ"
          save={(v) => save('rename', { ...v, id: selected })}
        />
        {#if member.active && member.status === 'ACTIVE' && member.role !== 'STUDENT'}
          <Form
            title="เพิ่มบทบาทในโรงเรียนนี้"
            description="เจ้าของบัญชีต้องเข้าสู่ระบบใหม่ด้วยรหัสผ่านเดิม"
            fields={[
              {
                key: 'role',
                label: 'บทบาทเพิ่มเติม',
                options: options.filter((o) => o.id !== member?.role),
              },
            ]}
            submit="เพิ่มบทบาท"
            save={(v) => save('addRole', { ...v, id: selected })}
          />
        {/if}
      </div>
    {/key}
  {:else}
    <Form
      title="สร้างบัญชีใหม่"
      description="ใช้ชื่อเข้าสู่ระบบที่ไม่ซ้ำกันทั้งระบบ รองรับ a–z ตัวเลข @ ขีดกลาง และขีดล่าง สำหรับนักเรียนให้ใช้ไฟล์ CSV"
      fields={[
        { key: 'login', label: 'ชื่อเข้าสู่ระบบ' },
        { key: 'name', label: 'ชื่อที่แสดง' },
        { key: 'role', label: 'บทบาท', options },
      ]}
      submit="สร้างและออกรหัสเชิญ"
      save={(v) => save('create', v)}
    />
  {/if}
  <Card.Root>
    <Card.Header><Card.Title>สมาชิกในโรงเรียน</Card.Title></Card.Header><Card.Content>
      <Grid
        rows={accounts}
        label="บัญชี"
        headers={['ชื่อผู้ใช้', 'ชื่อที่แสดง', 'บทบาท', 'สถานะ', 'จัดการ']}
        search={(m) => [m.login, m.display_name, m.id, roles[m.role]].join(' ')}
        group={(m) => roles[m.role]}
      >
        {#snippet children(m)}
          <Table.Cell>{m.login}</Table.Cell><Table.Cell>{m.display_name}</Table.Cell><Table.Cell>
            {roles[m.role]}
          </Table.Cell>
          <Table.Cell>
            <Badge variant={m.active ? 'secondary' : 'destructive'}>
              {!m.active
                ? 'ระงับ'
                : m.status === 'INVITED'
                  ? 'รอเปิดใช้'
                  : m.status === 'ACTIVE'
                    ? 'ใช้งาน'
                    : m.status}
            </Badge>
          </Table.Cell>
          <Table.Cell>
            <Button
              size="sm"
              variant="outline"
              onclick={() => {
                secret = ''
                selected = m.id
                window.scrollTo(0, 0)
              }}
            >
              จัดการบัญชี
            </Button>
          </Table.Cell>
        {/snippet}
      </Grid>
    </Card.Content>
  </Card.Root>
{/if}
