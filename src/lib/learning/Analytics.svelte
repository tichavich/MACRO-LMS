<script lang="ts">
  import type { ExamSummary } from '$lib/exam'
  import { Button } from '$lib/components/ui/button'
  import { Badge } from '$lib/components/ui/badge'
  import * as Select from '$lib/components/ui/native-select'
  import * as Tabs from '$lib/components/ui/tabs'
  import { ChartNoAxesColumn, ArrowRight } from '@lucide/svelte'
  let { data, inspect }: { data: ExamSummary; inspect: (id: string) => Promise<void> } = $props()
  let filter = $state('all')
  const labels = {
    ready: 'ยังไม่เริ่มสอบ',
    active: 'กำลังสอบ',
    pending: 'รอตรวจ',
    graded: 'รอเปิดผล',
    released: 'เปิดผลแล้ว',
  }
  let list = $derived(
    data.people.filter(
      (m) =>
        filter === 'all' ||
        (filter === 'incident' ? m.incident : filter === 'retake' ? m.canRetake : m.status === filter),
    ),
  )
  let cards = $derived([
    [
      'ส่งแล้ว',
      data.people.filter((p) => p.status !== 'ready' && p.status !== 'active').length +
        ' / ' +
        data.people.length,
    ],
    ['รอตรวจ', data.people.filter((p) => p.status === 'pending').length],
    ['แจ้งเหตุ', data.people.filter((p) => p.incident).length],
    ['คะแนนเฉลี่ย', (data.average ?? '–') + ' / ' + data.maximum],
  ])
</script>

<section
  id="analytics"
  aria-label="วิเคราะห์แบบทดสอบ"
  class="min-w-0 space-y-4 rounded-xl border bg-card p-4 md:p-6"
>
  <div class="flex flex-wrap items-center gap-2">
    <ChartNoAxesColumn class="text-primary" />
    <h2>วิเคราะห์แบบทดสอบ A2</h2>
  </div>
  <div class="grid grid-cols-2 gap-2 lg:grid-cols-4">
    {#each cards as card, i}
      <div
        class={['min-w-0 rounded-xl p-3', i === 3 ? 'bg-primary text-primary-foreground' : 'bg-muted']}
      >
        <p class="text-sm">{card[0]}</p>
        <strong class="text-xl tabular-nums">{card[1]}</strong>
      </div>
    {/each}
  </div>
  <p class="text-sm text-muted-foreground">
    ใช้รอบล่าสุดของผู้เรียนที่ยังอยู่ในห้อง · ค่าเฉลี่ยจาก {data.checked} คนที่ตรวจครบ · หมดเวลา {data.expired} คน
  </p>
  <Tabs.Root value="people">
    <Tabs.List class="grid w-full grid-cols-2">
      <Tabs.Trigger value="people">รายคน</Tabs.Trigger>
      <Tabs.Trigger value="items">รายข้อ</Tabs.Trigger>
    </Tabs.List>
    <Tabs.Content value="people" class="min-w-0 space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <Select.Root aria-label="กรองสถานะสอบ" bind:value={filter}>
          <Select.Option value="all">ทุกสถานะ</Select.Option>
          {#each Object.entries(labels) as [value, title]}<Select.Option {value}>
              {title}
            </Select.Option>{/each}
          <Select.Option value="incident">แจ้งเหตุ</Select.Option>
          <Select.Option value="retake">รอสอบซ่อม</Select.Option>
        </Select.Root>
        <p role="status" class="text-sm">แสดง {list.length} คน</p>
      </div>
      {#each list as person}
        <div class="flex flex-wrap items-center gap-3 border-t pt-3">
          <div class="min-w-0 grow [overflow-wrap:anywhere]">
            <p class="font-semibold">{person.name}</p>
            <p class="text-sm text-muted-foreground">{person.code} · รอบ {person.round}</p>
          </div>
          <div class="flex flex-wrap items-center gap-1">
            {#if person.incident}<Badge variant="destructive">แจ้งเหตุ</Badge>{/if}
            {#if person.canRetake}<Badge>รอสอบซ่อม</Badge>{/if}
            <Badge variant="secondary">{labels[person.status]}</Badge>
            {#if person.score !== null}<strong class="ml-1">{person.score} / {data.maximum}</strong>{/if}
          </div>
          {#if person.status !== 'ready'}
            <Button variant="outline" size="sm" onclick={() => inspect(person.id)}>
              ดูรอบสอบ<span class="sr-only"> {person.code}</span><ArrowRight />
            </Button>
          {/if}
        </div>
      {:else}<p>ไม่มีผู้เรียนในสถานะนี้</p>{/each}
    </Tabs.Content>
    <Tabs.Content value="items" class="min-w-0 space-y-4">
      <p class="text-sm text-muted-foreground">
        เรียงตามชุดต้นฉบับ นับเฉพาะผู้ส่งที่ได้รับข้อนั้น ร้อยละคะแนนเฉลี่ยคิดจากข้อที่ตรวจแล้ว รวมข้อเว้นว่าง
      </p>
      {#each data.questions as q, i}
        {const percent = $derived(
          q.checked ? Math.round((100 * q.points) / (q.checked * q.maximum)) : null,
        )}
        <article class="min-w-0 space-y-2 rounded-xl border p-3 [overflow-wrap:anywhere]">
          <div class="flex flex-wrap items-start justify-between gap-2">
            <h3>{i + 1}. {q.prompt}</h3>
            <strong class="text-primary">{percent === null ? 'ยังไม่มีคะแนน' : percent + '%'}</strong>
          </div>
          <div class="h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
            <div class="h-full rounded-full bg-primary" style:width={(percent ?? 0) + '%'}></div>
          </div>
          <p class="text-sm">ได้รับ {q.seen} คน · ตรวจแล้ว {q.checked} คน · เว้นว่าง {q.blank} คน</p>
          {#if q.choices.length}
            <details>
              <summary class="cursor-pointer text-sm font-semibold text-primary">
                จำนวนคนที่เลือกแต่ละคำตอบ
              </summary>
              {#each q.choices as choice}<div
                  class="mt-2 flex items-start justify-between gap-2 text-sm"
                >
                  <p>{choice.title}</p>
                  <span class="shrink-0 font-semibold">{choice.count} คน</span>
                </div>{/each}
            </details>
          {/if}
        </article>
      {/each}
    </Tabs.Content>
  </Tabs.Root>
</section>
