<script lang="ts">
  import { Check } from '@lucide/svelte'
  import { stages, colors, stage, titles } from './stages'
  import type { Phase } from './summary'
  let { phase }: { phase: Phase } = $props()
  let at = $derived(phase === 'DONE' ? 5 : stages.indexOf(stage(phase)))
</script>

<ol class="flex gap-1" aria-label="ขั้นการเรียน">
  {#each stages as name, i}
    <li
      class={[
        'flex flex-1 items-center justify-center gap-1 rounded-md border bg-muted py-1 text-sm font-semibold',
        { current: i === at, complete: i < at },
      ]}
      style:--stage={colors[name]}
      aria-current={i === at ? 'step' : undefined}
    >
      {#if i < at}<Check size={14} aria-hidden="true" />{/if}{name}
      <span class="sr-only">{titles[name]} {i < at ? 'ผ่านแล้ว' : i === at ? 'กำลังเรียน' : 'ยังไม่เปิด'}</span>
    </li>
  {/each}
</ol>

<style>
  .current {
    border-color: var(--stage);
    box-shadow: inset 0 -3px var(--stage);
    background: var(--card);
  }
  .complete {
    background: var(--secondary);
    color: var(--secondary-foreground);
  }
</style>
