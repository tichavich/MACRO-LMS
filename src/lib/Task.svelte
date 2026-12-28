<script lang="ts">
  let {
    fields = {},
    label,
    submit,
  }: {
    fields?: Record<string, string>
    label: string
    submit: (d: Record<string, string>) => Promise<unknown>
  } = $props()
  let busy = $state(false)
  async function save(e: SubmitEvent & { currentTarget: HTMLFormElement }) {
    e.preventDefault()
    const form = e.currentTarget
    busy = true
    try {
      if (await submit(Object.fromEntries(new FormData(form)) as Record<string, string>)) form.reset()
    } finally {
      busy = false
    }
  }
</script>

<form class="stack" onsubmit={save}>
  {#each Object.entries(fields) as [name, title]}<label>
      {title}{#if name === 'text'}<textarea required {name}></textarea>{:else}<input
          required
          {name}
        />{/if}
    </label>{/each}
  <button disabled={busy}>{label}</button>
</form>
