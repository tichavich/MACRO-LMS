<script lang="ts">
  import { PieChart } from 'layerchart'
  import { ChevronLeft, ChevronRight } from '@lucide/svelte'
  import { Button } from '$lib/components/ui/button'
  import * as Chart from '$lib/components/ui/chart'
  import * as Card from '$lib/components/ui/card'
  import { Skeleton } from '$lib/components/ui/skeleton'
  import { api, message } from '$lib/api'
  import { onMount } from 'svelte'
  import type { Room } from './types'
  let { rooms }: { rooms: Room[] } = $props()
  const limit = 5
  let start = $state(0)
  let data = $state<{ room: string; id: string; count: number; color: string }[]>(),
    error = $state('')
  const total = $derived(data?.reduce((sum, row) => sum + row.count, 0) ?? 0)
  // Bound the number of roster requests and retain only counts.
  onMount(() => load(0))
  function load(offset: number) {
    data = undefined
    error = ''
    start = offset
    void Promise.all(
      rooms.slice(start, start + limit).map(async (r, i) => ({
        room: r.class_code + ' · ' + r.offering_code,
        id: r.id,
        count: (await api('roster', { id: r.id })).length as number,
        color: 'var(--chart-' + (i + 1) + ')',
      })),
    )
      .then((rows) => (data = rows))
      .catch((e) => (error = message(e)))
  }
</script>

<Card.Root>
  <Card.Header>
    <Card.Title>ผู้เรียนแยกตามห้อง</Card.Title>
    <Card.Description>
      จำนวนที่ลงทะเบียน{rooms.length > limit
        ? 'ในห้องที่ ' + (start + 1) + '–' + Math.min(start + limit, rooms.length) + ' จาก ' + rooms.length
        : 'ในแต่ละห้อง'}
    </Card.Description>
  </Card.Header>
  <Card.Content class="flex flex-1 flex-col justify-center gap-5">
    {#if error}<p role="alert">{error}</p>
    {:else if !data}<Skeleton class="mx-auto size-44 rounded-full" />
    {:else}
      {#if !total}<p class="text-muted-foreground">ยังไม่มีผู้เรียนในห้องเหล่านี้</p>
      {:else}
        <div class="relative mx-auto size-44" aria-hidden="true">
          <Chart.Container config={{ count: { label: 'ผู้เรียน' } }} class="size-full aspect-square">
            <PieChart {data} key="id" value="count" c="color" innerRadius={63} padding={2} />
          </Chart.Container>
          <div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <strong class="text-3xl">{total}</strong><span class="text-muted-foreground">รายการ</span>
          </div>
        </div>
      {/if}
      <ul class="flex flex-col gap-3">
        {#each data as item}
          <li class="flex items-center gap-2">
            <span class="size-3 rounded-full" style:background={item.color}></span>
            <span>{item.room}</span>
            <strong class="ml-auto">{item.count} คน</strong>
          </li>
        {/each}
      </ul>
    {/if}
  </Card.Content>
  {#if rooms.length > limit}
    <Card.Footer class="justify-end gap-2">
      <Button
        aria-label="ดูกลุ่มห้องก่อนหน้า"
        size="icon-sm"
        variant="outline"
        disabled={(!data && !error) || start === 0}
        onclick={() => load(start - limit)}
      >
        <ChevronLeft />
      </Button>
      <Button
        aria-label="ดูกลุ่มห้องถัดไป"
        size="icon-sm"
        variant="outline"
        disabled={(!data && !error) || start + limit >= rooms.length}
        onclick={() => load(start + limit)}
      >
        <ChevronRight />
      </Button>
    </Card.Footer>
  {/if}
</Card.Root>
