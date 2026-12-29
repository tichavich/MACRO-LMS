<script lang="ts">
  import * as Card from '$lib/components/ui/card'
  import { Button } from '$lib/components/ui/button'
  import * as Field from '$lib/components/ui/field'
  import * as Select from '$lib/components/ui/native-select'
  import { Input } from '$lib/components/ui/input'
  import { toast } from 'svelte-sonner'
  import { message } from '$lib/api'
  import type { Snippet } from 'svelte'
  let {
    title,
    description,
    fields,
    submit,
    save,
    children,
  }: {
    title: string
    description?: string
    fields: {
      key: string
      label: string
      value?: string
      options?: { id: string; label: string }[]
      date?: boolean
      hint?: string
    }[]
    submit: string
    save: (values: Record<string, string>) => Promise<void>
    children?: Snippet
  } = $props()
  const prefix = $props.id()
  let busy = $state(false),
    error = $state('')
  async function send(event: SubmitEvent & { currentTarget: HTMLFormElement }) {
    event.preventDefault()
    if (busy) return
    const form = event.currentTarget
    busy = true
    error = ''
    try {
      await save(Object.fromEntries(new FormData(form)) as Record<string, string>)
      form.reset()
      toast.success('บันทึกข้อมูลแล้ว')
    } catch (e) {
      error = message(e)
    } finally {
      busy = false
    }
  }
</script>

<Card.Root>
  <Card.Header>
    <Card.Title>{title}</Card.Title>{#if description}<Card.Description>
        {description}
      </Card.Description>{/if}
  </Card.Header>
  <Card.Content>
    <form onsubmit={send}>
      <Field.Group class="gap-4">
        {#each fields as f}
          <Field.Field class="gap-2">
            <Field.Label for={prefix + f.key}>{f.label}</Field.Label>
            {#if f.options}
              <Select.Root required class="w-full min-w-0" id={prefix + f.key} name={f.key} value="">
                <Select.Option value="">เลือก{f.label}</Select.Option>
                {#each f.options as opt}<Select.Option value={opt.id}>{opt.label}</Select.Option>{/each}
              </Select.Root>
            {:else}
              <Input
                id={prefix + f.key}
                name={f.key}
                required
                type={f.date ? 'date' : 'text'}
                value={f.value ?? ''}
                placeholder={f.hint}
              />
            {/if}
          </Field.Field>
        {/each}
        {@render children?.()}
        {#if error}<p role="alert">{error}</p>{/if}
        <Button type="submit" disabled={busy} class="self-start">{submit}</Button>
      </Field.Group>
    </form>
  </Card.Content>
</Card.Root>
