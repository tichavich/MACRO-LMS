<script lang="ts">
  import * as Dialog from '$lib/components/ui/dialog'
  import { Button } from '$lib/components/ui/button'
  import { message } from '$lib/api'
  import { toast } from 'svelte-sonner'
  let {
    label,
    detail,
    save,
    danger = true,
  }: { label: string; detail: string; save: () => Promise<void>; danger?: boolean } = $props()
  let open = $state(false),
    busy = $state(false),
    error = $state('')
  async function commit() {
    busy = true
    try {
      await save()
      open = false
      toast.success('บันทึกข้อมูลแล้ว')
    } catch (e) {
      error = message(e)
    } finally {
      busy = false
    }
  }
</script>

<Dialog.Root bind:open>
  <Dialog.Trigger>
    {#snippet child({ props })}<Button
        {...props}
        size="sm"
        variant={danger ? 'destructive' : 'outline'}
        onclick={() => (error = '')}
      >
        {label}
      </Button>{/snippet}
  </Dialog.Trigger>
  <Dialog.Content>
    <Dialog.Header>
      <Dialog.Title>{label}</Dialog.Title><Dialog.Description>{detail}</Dialog.Description>
    </Dialog.Header>
    {#if error}<p role="alert">{error}</p>{/if}
    <Dialog.Footer>
      <Button variant="outline" disabled={busy} onclick={() => (open = false)}>ยกเลิก</Button>
      <Button variant={danger ? 'destructive' : 'default'} disabled={busy} onclick={commit}>
        ยืนยัน{label}
      </Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
