<script lang="ts">
  import { onMount } from 'svelte'
  import { Users, CheckCircle2, CalendarDays, BookOpen, ChevronRight, RefreshCw } from '@lucide/svelte'
  import type { PageProps } from './$types'
  import { api, message } from '$lib/api'
  import { Button } from '$lib/components/ui/button'
  import { Badge } from '$lib/components/ui/badge'
  import { Skeleton } from '$lib/components/ui/skeleton'
  import * as Card from '$lib/components/ui/card'
  import Identity from '$lib/office/Identity.svelte'
  import Track from '$lib/learning/Track.svelte'
  import { states, type Overview, type Status } from '$lib/learning/summary'
  import { stage, titles, dueDate } from '$lib/learning/stages'
  let { data }: PageProps = $props()
  type Child = { id: string; display_name: string }
  const help: Record<Status, string> = {
    ACTIVE: 'ชวนเล่าเรื่องที่กำลังเรียนและช่วยจัดเวลาให้ทำกิจกรรมต่อ',
    TEACHER: 'กำลังรอครูตรวจงานหรือเปิดกิจกรรมถัดไป',
    PEERS: 'กำลังรอกิจกรรมแลกเปลี่ยนกับเพื่อนหรือกิจกรรมทดแทน',
    RETURNED: 'ครูมีข้อเสนอแนะ ชวนเปิดบทเรียนด้วยบัญชีของนักเรียนเพื่อดูสิ่งที่ต้องแก้',
    DONE: 'ครูรับรองผลแล้ว ชวนเล่าว่านำสิ่งที่เรียนไปใช้ที่ไหนได้บ้าง',
  }
  let children = $state<Child[]>([]),
    selected = $state(''),
    units = $state<Overview[]>([]),
    busy = $state(true),
    error = $state('')
  let version = 0
  function clear() {
    version++
    children = []
    units = []
    busy = true
  }
  async function load(id?: string) {
    const n = ++version
    const change = id !== undefined
    if (change) {
      selected = id
      units = []
      busy = true
    }
    error = ''
    try {
      if (!change) {
        const home = await api('home')
        if (n !== version) return
        children = home.children
        if (!children.some((c) => c.id === selected)) {
          selected = children[0]?.id ?? ''
          units = []
          busy = true
        }
      }
      const result = selected ? await api('childProgress', { id: selected }) : []
      if (n === version) units = result
    } catch (e) {
      if (n !== version) return
      children = []
      units = []
      error = message(e)
    } finally {
      if (n === version) busy = false
    }
  }
  onMount(() => {
    function refresh() {
      if (document.hidden) clear()
      else void load()
    }
    refresh()
    const timer = setInterval(() => {
      if (!document.hidden && !busy) void load()
    }, 10000)
    window.addEventListener('focus', refresh)
    window.addEventListener('online', refresh)
    window.addEventListener('pagehide', clear)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      version++
      clearInterval(timer)
      window.removeEventListener('focus', refresh)
      window.removeEventListener('online', refresh)
      window.removeEventListener('pagehide', clear)
      document.removeEventListener('visibilitychange', refresh)
    }
  })
</script>

<svelte:head><title>ติดตามบุตรหลาน · MACRO LMS</title></svelte:head>
<div class="grid min-w-0 gap-6">
  <div class="flex flex-wrap items-center justify-between gap-3">
    <h1>ติดตามบุตรหลาน</h1>
    <Button
      variant="outline"
      disabled={busy}
      onclick={() => {
        busy = true
        void load()
      }}
    >
      <RefreshCw />อัปเดต
    </Button>
  </div>
  <div class="grid min-w-0 items-start gap-5 lg:grid-cols-[18rem_minmax(0,1fr)]">
    <div class="grid min-w-0 gap-4">
      <Card.Root class="rounded-2xl">
        <Card.Content class="grid gap-2">
          <h2 class="mb-2 flex items-center gap-2">
            <Users size={21} class="text-primary" />เลือกบุตรหลาน
          </h2>
          {#each children as child (child.id)}
            <button
              data-slot="child"
              class="flex min-h-12 items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left hover:bg-muted"
              aria-pressed={child.id === selected}
              onclick={() => load(child.id)}
            >
              {child.display_name}
              {#if child.id === selected}<CheckCircle2 class="shrink-0" size={19} />{:else}<ChevronRight
                  size={19}
                />{/if}
            </button>
          {/each}
          <p class="mt-2 text-sm text-muted-foreground">ดูได้เฉพาะภาพรวมของเด็กที่โรงเรียนยืนยันความสัมพันธ์แล้ว</p>
        </Card.Content>
      </Card.Root>
      <Identity current={data.user.id} />
    </div>
    <div class="grid min-w-0 gap-4" aria-busy={busy}>
      {#if busy}<Skeleton class="h-52 rounded-2xl" /><span role="status" class="sr-only">
          กำลังโหลดภาพรวม
        </span>
      {:else if error}<p role="alert">{error}</p>
        <Button class="justify-self-start" onclick={() => load()}>ลองอีกครั้ง</Button>
      {:else if !children.length}
        <Card.Root>
          <Card.Content class="space-y-2">
            <h2>ยังไม่มีบุตรหลานที่เชื่อมไว้</h2>
            <p>กรุณาติดต่อผู้ดูแลโรงเรียนเพื่อตรวจสอบความสัมพันธ์</p>
          </Card.Content>
        </Card.Root>
      {:else}
        <section class="rounded-2xl bg-[#104944] p-6 text-white">
          <p class="flex items-center gap-2 text-[#b6f3df]"><BookOpen size={20} />ภาพรวมการเรียน</p>
          <h2 class="mt-2" aria-live="polite">
            เรียนจบแล้ว {units.filter((u) => u.status === 'DONE').length} จาก {units.length} หน่วย
          </h2>
          <p class="mt-2">รายการเรียงตามกำหนดส่ง · ดูข้อมูลได้อย่างเดียว</p>
        </section>
        {#each units as unit}
          <Card.Root class="min-w-0 rounded-2xl">
            <Card.Content class="grid min-w-0 gap-4">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <p class="font-semibold text-primary">{unit.subject}</p>
                <Badge variant="secondary">{states[unit.status]}</Badge>
              </div>
              <h2>{unit.title}</h2>
              <p class="flex items-center gap-2 text-muted-foreground">
                <CalendarDays size={17} />กำหนดส่ง {dueDate(unit.due)}
              </p>
              <Track phase={unit.phase} />
              <p class="font-semibold">
                {unit.phase === 'DONE' ? 'ครบทั้ง 5 ขั้น' : unit.phase + ' · ' + titles[stage(unit.phase)]}
              </p>
              <p class="rounded-xl bg-muted p-4">{help[unit.status]}</p>
            </Card.Content>
          </Card.Root>
        {:else}
          <p class="rounded-xl border bg-card p-6">ยังไม่มีหน่วยที่เปิดสอนสำหรับเด็กคนนี้</p>
        {/each}
      {/if}
    </div>
  </div>
</div>

<style>
  button[aria-pressed='true'] {
    background: var(--secondary);
    color: var(--secondary-foreground);
    border-color: var(--primary);
    font-weight: 600;
  }
</style>
