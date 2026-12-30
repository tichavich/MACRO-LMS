<script lang="ts">
  import { ArrowDown, Check, LockKeyhole } from '@lucide/svelte'
  import { Button } from '$lib/components/ui/button'
  import { Badge } from '$lib/components/ui/badge'
  import { guidance, states } from './summary'
  import { stage, stages, colors, titles } from './stages'
  let { state }: { state: Parameters<typeof guidance>[0] } = $props()
  let current: (typeof stages)[number] = $derived(stage(state.phase))
  let at = $derived(state.phase === 'DONE' ? 5 : stages.indexOf(current))
  let action = $derived(guidance(state))
  function jump(name: string, target = '') {
    const section = document.getElementById(
      'stage-' + (name === 'A' && state.phase === 'A1' ? 'M' : name),
    )
    if (!section) return
    if (section instanceof HTMLDetailsElement) section.open = true
    const focus =
      (target && (target.startsWith('#quiz') ? document : section).querySelector<HTMLElement>(target)) ||
      section.querySelector<HTMLElement>('summary,h2') ||
      section
    focus.focus({ preventScroll: true })
    focus.scrollIntoView({ block: 'center' })
  }
</script>

<div class="grid gap-4">
  <h1>{state.design.title}</h1>
  <nav aria-label="ขั้นการเรียน" class="grid grid-cols-5 gap-1 sm:gap-3">
    {#each stages as name, i}
      <button
        data-slot="stage"
        style:--stage={colors[name]}
        class="grid justify-items-center gap-1 rounded-xl border bg-card px-1 py-3 enabled:hover:bg-secondary"
        disabled={i > at}
        aria-current={i === at ? 'step' : undefined}
        onclick={() => jump(name)}
      >
        <span class="flex items-center gap-1 text-lg font-bold">
          {#if i < at}<Check size={15} />{:else if i > at}<LockKeyhole size={13} />{/if}{name}
        </span>
        <span class="text-sm font-semibold max-sm:sr-only">{titles[name]}</span>
        <span class="text-xs text-muted-foreground">
          {i < at ? 'ผ่านแล้ว' : i === at ? 'ตอนนี้' : 'ล็อก'}
        </span>
      </button>
    {/each}
  </nav>
  <div class="rounded-2xl border bg-card p-5">
    <p class="font-semibold text-primary">โจทย์ร่วม</p>
    <p class="mt-1 text-lg font-semibold">{state.design.prompt}</p>
    <div class="mt-4 flex flex-wrap items-center gap-3 border-t pt-4">
      <div class="grow">
        <div class="flex flex-wrap items-center gap-2">
          <h2>ขั้นปัจจุบัน · {state.phase}</h2>
          <Badge variant="secondary">{states[action.status]}</Badge>
        </div>
        <p class="mt-2" aria-live="polite">{action.next}</p>
        {#if at < 4}<p class="mt-1 text-sm text-muted-foreground">
            ผ่านขั้น {current} · {titles[current]} เพื่อเปิดขั้น {stages[at + 1]}
          </p>{/if}
      </div>
      <Button onclick={() => jump(current, action.target)}>
        {action.status === 'DONE' ? 'ดูผลการเรียน' : action.target ? 'ไปทำงานต่อ' : 'ดูรายละเอียด'}<ArrowDown
        />
      </Button>
    </div>
  </div>
</div>

<style>
  button {
    box-shadow: inset 0 4px var(--stage);
  }
  button[aria-current] {
    background: var(--secondary);
    color: var(--secondary-foreground);
    border-color: var(--primary);
  }
  button:disabled {
    background: var(--muted);
    box-shadow: none;
  }
</style>
