<script lang="ts">
  import Identity from './Identity.svelte'
  import Monitor from './admin/Monitor.svelte'
  import Care from './admin/Care.svelte'
  import Teaching from './admin/Teaching.svelte'
  import Members from './admin/Members.svelte'
  import Setup from './admin/School.svelte'
  import { onMount } from 'svelte'
  import { page } from '$app/state'
  import {
    BookOpen,
    School,
    Users,
    Plus,
    UserCheck,
    ShieldCheck,
    ClipboardCheck,
    Upload,
    ArrowUpRight,
    LibraryBig,
  } from '@lucide/svelte'
  import * as Card from '$lib/components/ui/card'
  import * as Table from '$lib/components/ui/table'
  import * as Alert from '$lib/components/ui/alert'
  import { Skeleton } from '$lib/components/ui/skeleton'
  import { Badge } from '$lib/components/ui/badge'
  import { Button } from '$lib/components/ui/button'
  import { api, message } from '$lib/api'
  import Registry from '$lib/Registry.svelte'
  import Grid from './Grid.svelte'
  import Roster from './Roster.svelte'
  import Import from './Import.svelte'
  import { roles, navigation, type Viewer } from './navigation'
  import type { Home, Unit } from './types'
  let { user }: { user: Viewer } = $props()
  let home = $state<Home>(),
    runs = $state<Unit[]>([]),
    error = $state('')
  const admin = $derived(user.role === 'ADMIN'),
    teacher = $derived(user.role === 'TEACHER')
  const selected = $derived(navigation(user.role).find((x) => x.href === '/portal' + page.url.search))
  const view = $derived(selected ? page.url.searchParams.get('view') : null)
  const terms = $derived([...new Set(home?.rooms.map((r) => r.term_code))])
  const metrics = $derived(
    home
      ? [
          { label: 'ห้องเรียน', count: home.rooms.length, icon: School, href: '/portal?view=rooms' },
          teacher
            ? { label: 'หน่วยที่เปิดสอน', count: runs.length, icon: BookOpen, href: '/portal?view=rooms' }
            : {
                label: 'รายวิชา',
                count: new Set(home.rooms.map((r) => r.offering_code)).size,
                icon: LibraryBig,
                href: '/portal?view=rooms',
              },
          teacher
            ? {
                label: 'รายการติดตาม',
                count: home.alerts.length,
                icon: UserCheck,
                href: '/portal?view=alerts',
              }
            : admin
              ? {
                  label: 'รายการสิทธิ์',
                  count: home.rights.length,
                  icon: ShieldCheck,
                  href: '/portal?view=rights',
                }
              : {
                  label: 'ภาคเรียน',
                  count: terms.length,
                  icon: ClipboardCheck,
                  href: '/portal?view=rooms',
                },
        ]
      : [],
  )
  async function refresh() {
    error = ''
    try {
      const result = await api('home')
      if (teacher) runs = await api('runs')
      home = result
    } catch (e) {
      error = message(e)
    }
  }
  onMount(() => {
    void refresh()
  })
</script>

<div class="flex flex-col gap-6">
  <div class="flex flex-wrap items-center justify-between gap-4">
    <div>
      <h1>
        {view ? selected?.label : teacher ? 'ภาพรวมการสอน' : admin ? 'ภาพรวมโรงเรียน' : 'ภาพรวมงานทะเบียน'}
      </h1>
      <p class="mt-1 text-sm text-muted-foreground">
        {user.display_name} · {user.code}{terms.length === 1 ? ' · ภาคเรียน ' + terms[0] : ''}
      </p>
    </div>
    {#if teacher}<Button href="/studio" size="lg"><Plus data-icon="inline-start" />ออกแบบหน่วย</Button>
    {:else if user.role === 'REGISTRAR' && !view}<Button href="/portal?view=results" size="lg">
        <ClipboardCheck data-icon="inline-start" />ทะเบียน · ตรวจยอดรายคน
      </Button>
    {:else if view !== 'import'}<Button href="/portal?view=import" size="lg">
        <Upload data-icon="inline-start" />นำเข้ารายชื่อ
      </Button>{/if}
  </div>
  {#if admin && !view}<Monitor compact />{/if}
  {#if !view && user.id}<Identity current={user.id} />{/if}
  {#if error}
    <Alert.Root variant="destructive">
      <Alert.Title>โหลดข้อมูลไม่สำเร็จ</Alert.Title><Alert.Description>{error}</Alert.Description>
    </Alert.Root>
    <Button class="self-start" variant="outline" onclick={refresh}>ลองอีกครั้ง</Button>
  {:else if !home}
    <Skeleton class="h-32" /><Skeleton class="h-72" />
  {:else if view === 'monitor'}<Monitor />
  {:else if view === 'results'}
    <Registry />
  {:else if view === 'import'}
    <Import {refresh} />
  {:else if view === 'members' || view === 'history'}
    {#key view}<Members {refresh} history={view === 'history'} />{/key}
  {:else if view === 'calendar' || view === 'families'}{#key view}<Care
        calendar={view === 'calendar'}
      />{/key}
  {:else if view === 'teaching'}<Teaching rooms={home.rooms} {refresh} />
  {:else if view === 'setup'}<Setup {refresh} />
  {:else if view === 'rights'}
    <Card.Root>
      <Card.Header>
        <Card.Title>รายงานสิทธิ์ในโรงเรียน</Card.Title><Card.Description>
          แสดงสิทธิ์ตามบัญชีและห้องเรียนที่ได้รับมอบหมาย
        </Card.Description>
      </Card.Header>
      <Card.Content>
        <Grid
          rows={home.rights}
          label="สิทธิ์"
          headers={['ชื่อ', 'บทบาท', 'ห้อง', 'สถานะ', 'สิทธิ์เพิ่มเติม']}
          group={(r) => roles[r.role] ?? r.role}
          search={(r) =>
            [r.display_name, r.class_code, r.role, roles[r.role], r.active ? 'ใช้งาน' : 'ระงับ'].join(' ')}
        >
          {#snippet children(r)}
            <Table.Cell>{r.display_name}</Table.Cell><Table.Cell>
              {roles[r.role] ?? r.role}
            </Table.Cell><Table.Cell>{r.class_code ?? '–'}</Table.Cell>
            <Table.Cell>
              <Badge variant={r.active ? 'secondary' : 'destructive'}>
                {r.active ? 'ใช้งาน' : 'ระงับ'}
              </Badge>
            </Table.Cell>
            <Table.Cell>
              {[r.can_confirm ? 'รับรองผล' : '', r.can_export ? 'ส่งออก' : '']
                .filter(Boolean)
                .join(' · ') || '–'}
            </Table.Cell>
          {/snippet}
        </Grid>
      </Card.Content>
    </Card.Root>
  {:else if view === 'alerts'}
    <Card.Root>
      <Card.Header><Card.Title>ติดตามผู้เรียนที่ทำงานได้เกิน 5 วันเรียน</Card.Title></Card.Header>
      <Card.Content>
        <Grid
          rows={home.alerts}
          label="รายการติดตาม"
          headers={['ชื่อ', 'ขั้น', 'ดำเนินการ']}
          group={(r) => r.phase}
          search={(r) => r.display_name + ' ' + r.phase}
          empty="ยังไม่มีรายการที่ต้องติดตาม"
        >
          {#snippet children(r)}
            <Table.Cell>{r.display_name}</Table.Cell><Table.Cell><Badge>{r.phase}</Badge></Table.Cell>
            <Table.Cell>
              <Button href={'/learn/' + r.run_id} variant="outline" size="sm">เข้าห้องเรียน</Button>
            </Table.Cell>
          {/snippet}
        </Grid>
      </Card.Content>
    </Card.Root>
  {:else}
    {#if !view}
      <div class="grid gap-4 lg:grid-cols-3">
        {#each metrics as metric, i}
          <a href={metric.href}>
            <Card.Root class="h-full">
              <Card.Content class="flex flex-row items-center gap-4">
                <div
                  class="flex size-12 shrink-0 items-center justify-center rounded-xl"
                  style:color={'var(--chart-' + (i + 1) + ')'}
                  style:background="color-mix(in srgb,currentColor 12%, transparent)"
                >
                  <metric.icon />
                </div>
                <div>
                  <p class="text-muted-foreground">{metric.label}</p>
                  <strong class="text-3xl">{metric.count}</strong>
                </div>
                <ArrowUpRight class="mb-auto ml-auto size-4 text-muted-foreground lg:max-xl:hidden" />
              </Card.Content>
            </Card.Root>
          </a>
        {/each}
      </div>
    {/if}
    <div class={view ? '' : 'grid gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(18rem,1fr)]'}>
      <Card.Root>
        <Card.Header>
          <Card.Title class="flex items-center gap-2">
            <Users class="size-5 text-primary" />{teacher ? 'ห้องเรียนของฉัน' : 'ห้องเรียนทั้งหมด'}
          </Card.Title>
          <Card.Description>
            {teacher ? 'เลือกหน่วยเพื่อจัดการกิจกรรมและตรวจงาน' : 'เลือกห้องเพื่อตรวจสอบรายชื่อผู้เรียน'}
          </Card.Description>
        </Card.Header>
        <Card.Content>
          <Grid
            rows={home.rooms}
            label="ห้องเรียน"
            headers={teacher ? ['ห้องเรียน', 'หน่วยที่เปิดสอน', 'ผู้เรียน'] : ['ห้องเรียน', 'ภาคเรียน', 'ผู้เรียน']}
            group={(r) => r.term_code}
            search={(r) =>
              [
                r.class_code,
                r.offering_code,
                r.term_code,
                ...runs.filter((u) => u.class_id === r.id).map((u) => u.design.title),
              ].join(' ')}
          >
            {#snippet children(room)}
              <Table.Cell>
                <strong>{room.class_code}</strong>
                <p class="text-xs text-muted-foreground">{room.offering_code}</p>
              </Table.Cell>
              <Table.Cell class="whitespace-normal">
                {#if teacher}
                  <div class="flex min-w-32 flex-col gap-2">
                    {#each runs.filter((u) => u.class_id === room.id) as unit}
                      <a href={'/learn/' + unit.id} class="font-semibold text-primary hover:underline">
                        {unit.design.title}
                        <p class="text-xs font-normal text-muted-foreground">กำหนดส่ง {unit.due}</p>
                      </a>
                    {:else}<Badge variant="outline">ยังไม่เปิดสอน</Badge>{/each}
                  </div>
                {:else}{room.term_code}{/if}
              </Table.Cell>
              <Table.Cell><Roster {room} {admin} {refresh} /></Table.Cell>
            {/snippet}
          </Grid>
        </Card.Content>
      </Card.Root>
      {#if !view}
        {#key home}
          {#await import('./Enrollment.svelte')}
            <Skeleton class="h-72" />
          {:then chart}
            <chart.default rooms={home.rooms} />
          {:catch}
            <p role="alert">โหลดกราฟไม่สำเร็จ กรุณาโหลดหน้าใหม่อีกครั้ง</p>
          {/await}
        {/key}
      {/if}
    </div>
  {/if}
</div>
