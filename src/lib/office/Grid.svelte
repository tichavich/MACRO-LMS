<script lang="ts" generics="T">
  import type { Snippet } from 'svelte'
  import * as Table from '$lib/components/ui/table'
  import * as Select from '$lib/components/ui/native-select'
  import * as Empty from '$lib/components/ui/empty'
  import { Input } from '$lib/components/ui/input'
  import { Button } from '$lib/components/ui/button'
  import { ChevronLeft, ChevronRight, Search, ListFilter } from '@lucide/svelte'
  let {
    rows,
    headers,
    label,
    search,
    group,
    children,
    empty = 'ยังไม่มีรายการ',
  }: {
    rows: T[]
    headers: string[]
    label: string
    search: (item: T) => string
    group?: (item: T) => string
    children: Snippet<[T]>
    empty?: string
  } = $props()
  let query = $state(''),
    filter = $state(''),
    index = $state(0)
  const limit = 8
  const options = $derived(group ? [...new Set(rows.map(group))] : [])
  const matches = $derived(
    rows.filter(
      (r) =>
        (!options.includes(filter) || group?.(r) === filter) &&
        search(r).toLowerCase().includes(query.trim().toLowerCase()),
    ),
  )
  const pages = $derived(Math.ceil(matches.length / limit))
  const current = $derived(Math.max(0, Math.min(index, pages - 1)))
</script>

<div class="flex min-w-0 flex-col gap-4">
  {#if rows.length}
    <div class="flex flex-wrap items-center gap-2">
      <div class="relative min-w-36 flex-1">
        <Search class="absolute top-2.5 left-3 size-4 text-muted-foreground" />
        <Input
          type="search"
          class="pl-9"
          aria-label={'ค้นหา' + label}
          placeholder={'ค้นหา' + label}
          bind:value={query}
          oninput={() => (index = 0)}
        />
      </div>
      {#if group}
        <Select.Root aria-label={'กรอง' + label} bind:value={filter} onchange={() => (index = 0)}>
          <Select.Option value="">ทั้งหมด</Select.Option>
          {#each options as option}<Select.Option value={option}>{option}</Select.Option>{/each}
        </Select.Root>
      {/if}
    </div>
  {/if}
  {#if matches.length}
    <Table.Root aria-label={label}>
      <Table.Header>
        <Table.Row>
          {#each headers as title}<Table.Head>{title}</Table.Head>{/each}
        </Table.Row>
      </Table.Header>
      <Table.Body>
        {#each matches.slice(current * limit, (current + 1) * limit) as item (item)}
          <Table.Row>{@render children(item)}</Table.Row>
        {/each}
      </Table.Body>
    </Table.Root>
    <div class="flex items-center justify-between gap-3 text-sm text-muted-foreground">
      <span>{matches.length} รายการ</span>
      {#if pages > 1}
        <div class="flex items-center gap-3">
          <Button
            size="icon-sm"
            variant="outline"
            disabled={!current}
            aria-label="หน้าก่อนหน้า"
            onclick={() => (index = current - 1)}
          >
            <ChevronLeft />
          </Button>
          {current + 1} / {pages}
          <Button
            size="icon-sm"
            variant="outline"
            disabled={current + 1 === pages}
            aria-label="หน้าถัดไป"
            onclick={() => (index = current + 1)}
          >
            <ChevronRight />
          </Button>
        </div>
      {/if}
    </div>
  {:else}
    <Empty.Root>
      <Empty.Header>
        <Empty.Media variant="icon"><ListFilter /></Empty.Media><Empty.Title>
          {rows.length ? 'ไม่พบรายการที่ค้นหา' : empty}
        </Empty.Title>
      </Empty.Header>
    </Empty.Root>
  {/if}
</div>
