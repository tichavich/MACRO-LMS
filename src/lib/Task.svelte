<script lang="ts">
  import { tick } from 'svelte'
  import { message } from './api'
  let {
    fields = {},
    label,
    submit,
  }: {
    fields?: Record<string, string>
    label: string
    submit: (d: Record<string, string>) => Promise<unknown>
  } = $props()
  const prefix = $props.id()
  let busy = $state(false),
    errors = $state<Record<string, string>>({}),
    general = $state('')
  function attributes(name: string) {
    const id = prefix + '-' + name
    return {
      id,
      name,
      required: true,
      'aria-invalid': errors[name] ? true : undefined,
      'aria-describedby': errors[name] ? id + '-error' : undefined,
      oninput: () => {
        delete errors[name]
      },
    }
  }
  async function save(e: SubmitEvent & { currentTarget: HTMLFormElement }) {
    e.preventDefault()
    if (busy) return
    const form = e.currentTarget,
      values = Object.fromEntries(new FormData(form)) as Record<string, string>
    errors = {}
    general = ''
    for (const [name, title] of Object.entries(fields)) {
      if (!values[name]?.trim()) errors[name] = 'กรุณากรอก' + title
    }
    busy = true
    try {
      if (!Object.keys(errors).length && (await submit(values))) form.reset()
    } catch (e) {
      const field = (e as { field?: string }).field
      if (field && Object.hasOwn(fields, field)) errors[field] = message(e)
      else general = message(e)
    } finally {
      busy = false
    }
    await tick()
    const first = form.querySelector<HTMLElement>('[aria-invalid="true"]')
    if (first) {
      first.focus()
      first.scrollIntoView({ block: 'center' })
    }
  }
</script>

<form class="stack" novalidate onsubmit={save}>
  {#each Object.entries(fields) as [name, title]}
    <div class="min-w-0">
      <label for={prefix + '-' + name}>{title}</label>
      {#if name === 'text'}<textarea {...attributes(name)}></textarea>{:else}<input
          {...attributes(name)}
        />{/if}
      {#if errors[name]}<p
          id={prefix + '-' + name + '-error'}
          class="mt-1 text-sm font-semibold text-red-800 dark:text-red-300"
          role="alert"
        >
          {errors[name]}
        </p>{/if}
    </div>
  {/each}
  {#if general}<p role="alert">{general}</p>{/if}
  <button disabled={busy}>{label}</button>
</form>

<style>
  form :global([aria-invalid='true']) {
    border: 2px solid #b42318;
  }
  input:focus,
  textarea:focus {
    outline: 3px solid #08776b;
    outline-offset: 2px;
  }
</style>
