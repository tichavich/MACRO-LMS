<script lang="ts">
  import { onMount } from 'svelte'
  import {
    BookOpen,
    ArrowRight,
    CalendarDays,
    Clock3,
    CircleCheck,
    NotebookPen,
    RefreshCw,
  } from '@lucide/svelte'
  import { api, message } from '$lib/api'
  import { Button } from '$lib/components/ui/button'
  import { Badge } from '$lib/components/ui/badge'
  import { Skeleton } from '$lib/components/ui/skeleton'
  import * as Card from '$lib/components/ui/card'
  import Track from './Track.svelte'
  import { states, type MyUnit } from './summary'
  import { dueDate, stage, titles } from './stages'
  const filters = ['ทั้งหมด', 'ต้องทำ', 'รอครูหรือเพื่อน', 'เรียนจบแล้ว']
  const icons = [NotebookPen, Clock3, CircleCheck]
  function group(u: MyUnit) {
    return u.status === 'DONE' ? 3 : u.status === 'TEACHER' || u.status === 'PEERS' ? 2 : 1
  }
  let units = $state<MyUnit[]>([]),
    active = $state(0),
    busy = $state(true),
    error = $state('')
  let next = $derived(units.find((u) => group(u) === 1))
  let shown = $derived(units.filter((u) => !active || group(u) === active))
  let version = 0
  async function load() {
    const n = ++version
    try {
      const data = await api('myProgress')
      if (n === version) {
        units = data
        error = ''
      }
    } catch (e) {
      if (n === version) {
        units = []
        error = message(e)
      }
    } finally {
      if (n === version) busy = false
    }
  }
  onMount(() => {
    void load()
    const refresh = () => {
      if (!document.hidden) void load()
    }
    window.addEventListener('focus', refresh)
    window.addEventListener('online', refresh)
    return () => {
      version++
      window.removeEventListener('focus', refresh)
      window.removeEventListener('online', refresh)
    }
  })
</script>

<div class="grid min-w-0 gap-6">
  <div class="flex flex-wrap items-center justify-between gap-3">
    <h1>ห้องของฉัน</h1>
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
  {#if busy}
    <Skeleton class="h-64 rounded-2xl" /><span role="status" class="sr-only">กำลังโหลดหน่วยเรียน</span>
  {:else if error}
    <Card.Root>
      <Card.Content>
        <p role="alert">{error}</p>
        <Button onclick={load}>ลองอีกครั้ง</Button>
      </Card.Content>
    </Card.Root>
  {:else if !units.length}
    <Card.Root>
      <Card.Content class="grid justify-items-center gap-3 py-12 text-center">
        <BookOpen size={42} class="text-primary" />
        <h2>ยังไม่มีหน่วยที่เปิดสอน</h2>
        <p>เมื่อครูเปิดหน่วยให้ห้องของคุณแล้ว กดอัปเดตเพื่อเริ่มเรียน</p>
      </Card.Content>
    </Card.Root>
  {:else}
    <div class="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(18rem,1fr)]">
      <section class="focus-unit relative isolate overflow-hidden rounded-2xl p-6 text-white sm:p-8">
        <svg
          class="pointer-events-none absolute right-0 top-0 -z-10 hidden h-full w-[37%] sm:block"
          viewBox="0 0 260 290"
          aria-hidden="true"
        >
          <g transform="rotate(-15 150 145)" stroke="#d0fff4" fill="none">
            <circle cx="146" cy="140" r="110" stroke-dasharray="4 7" opacity=".45" />
            <circle cx="146" cy="140" r="81" fill="#286962" />
            <path d="M146 140V59A81 81 0 0 1 227 140Z" fill="#ffd083" />
            <path d="M146 140H65A81 81 0 0 1 146 59Z" fill="#65d8b5" />
            <path d="M146 140H65M146 140V221M89 83L203 197M203 83L89 197" />
            <circle cx="40" cy="202" r="7" fill="#ffd083" stroke="none" />
            <path d="M34 26v26M21 39h26M220 230v26M207 243h26" stroke-width="3" />
          </g>
        </svg>
        <div class="grid justify-items-start gap-3 sm:w-[64%]">
          {#if next}
            <p class="text-sm font-semibold text-[#b6f3df]">
              {next.subject} · {next.room} · {next.term}
            </p>
            <h2>{next.title}</h2>
            <p>{stage(next.phase)} · {next.next}</p>
            <p class="flex items-center gap-2"><CalendarDays size={17} />กำหนดส่ง {dueDate(next.due)}</p>
            <Button
              href={'/learn/' + next.run}
              class="mt-2 rounded-xl bg-[#ffda92] px-6 text-base text-[#163431] hover:bg-[#ffe6b7]"
            >
              เรียนต่อ <ArrowRight />
            </Button>
          {:else}
            <BookOpen size={36} />
            <h2>{units.every((u) => u.status === 'DONE') ? 'เรียนครบทุกหน่วยแล้ว' : 'ส่งงานที่ทำได้ครบแล้ว'}</h2>
            <p>
              {units.every((u) => u.status === 'DONE')
                ? 'เปิดหน่วยเพื่อดูผลและใบรับได้ด้านล่าง'
                : 'ตรวจสถานะหน่วยที่รอครูหรือกิจกรรมเพื่อนได้ด้านล่าง'}
            </p>
          {/if}
        </div>
      </section>
      <Card.Root class="min-w-0 rounded-2xl">
        <Card.Content class="grid gap-2">
          <h2>ภาพรวมการเรียน</h2>
          {#each icons as Icon, i}
            <button
              data-slot="filter"
              class="flex min-h-12 items-center gap-3 rounded-xl px-3 text-left text-base hover:bg-muted"
              aria-pressed={active === i + 1}
              onclick={() => (active = active === i + 1 ? 0 : i + 1)}
            >
              <Icon size={20} class="shrink-0 text-primary" />{filters[i + 1]}<b
                class="ml-auto tabular-nums"
              >
                {units.filter((u) => group(u) === i + 1).length}
              </b>
            </button>
          {/each}
        </Card.Content>
      </Card.Root>
    </div>
    <div class="flex flex-wrap items-center gap-3">
      <h2>หน่วยการเรียนรู้</h2>
      <span role="status" class="text-muted-foreground">{filters[active]} · {shown.length} หน่วย</span>
      {#if active}<Button variant="outline" onclick={() => (active = 0)}>แสดงทั้งหมด</Button>{/if}
    </div>
    <div class="grid min-w-0 gap-4 md:grid-cols-2 lg:grid-cols-3">
      {#each shown as unit (unit.run)}
        <Card.Root class="min-w-0 rounded-2xl">
          <Card.Content class="flex h-full flex-col gap-4 text-base">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="text-sm text-muted-foreground">
                {unit.subject} · {unit.room} · {unit.term}
              </span><Badge variant={unit.status === 'RETURNED' ? 'destructive' : 'secondary'}>
                {states[unit.status]}
              </Badge>
            </div>
            <h3>{unit.title}</h3>
            <Track phase={unit.phase} />
            <div>
              <p class="font-semibold">
                {unit.phase === 'DONE'
                  ? 'ครบทั้ง 5 ขั้น'
                  : stage(unit.phase) + ' · ' + titles[stage(unit.phase)]}{unit.questPercent !== null
                  ? ' · ภารกิจ ' + unit.questPercent + '%'
                  : ''}
              </p>
              <p class="text-muted-foreground">{unit.next}</p>
            </div>
            <div class="mt-auto flex flex-wrap items-center justify-between gap-2 border-t pt-3">
              <span class="text-sm">ส่งภายใน {dueDate(unit.due)}</span>
              <Button
                variant="outline"
                href={'/learn/' + unit.run}
                aria-label={(unit.status === 'DONE' ? 'ดูผล ' : 'เปิดหน่วย ') +
                  unit.title +
                  ' ' +
                  unit.room}
              >
                {unit.status === 'DONE' ? 'ดูผล' : 'เปิดหน่วย'}<ArrowRight />
              </Button>
            </div>
          </Card.Content>
        </Card.Root>
      {:else}<p>ไม่มีหน่วยในรายการนี้</p>{/each}
    </div>
  {/if}
</div>

<style>
  .focus-unit {
    background-color: #104944;
    background-image: radial-gradient(#ffffff14 1px, transparent 1px);
    background-size: 18px 18px;
  }
  .focus-unit h2 {
    font-size: clamp(1.5rem, 3vw, 2rem);
  }
  button[aria-pressed='true'] {
    background: var(--secondary);
    color: var(--secondary-foreground);
  }
</style>
