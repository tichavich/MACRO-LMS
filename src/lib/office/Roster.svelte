<script lang="ts">
  import * as Dialog from '$lib/components/ui/dialog'
  import * as Table from '$lib/components/ui/table'
  import { Button } from '$lib/components/ui/button'
  import { Skeleton } from '$lib/components/ui/skeleton'
  import { UsersRound } from '@lucide/svelte'
  import { toast } from 'svelte-sonner'
  import Grid from './Grid.svelte'
  import { api, message } from '$lib/api'
  import type { Room, Person } from './types'
  let { room, admin, refresh }: { room: Room; admin: boolean; refresh: () => Promise<void> } = $props()
  let open = $state(false),
    students = $state<Person[]>(),
    busy = $state(false),
    error = $state(''),
    invite = $state(''),
    selected = $state<Person>()
  async function perform(fn: () => Promise<void>) {
    if (busy) return
    error = invite = ''
    busy = true
    try {
      await fn()
    } catch (e) {
      error = message(e)
    } finally {
      busy = false
    }
  }
  function change(value: boolean) {
    open = value
    students = selected = undefined
    if (open)
      void perform(async () => {
        students = await api('roster', { id: room.id })
      })
  }
</script>

<Dialog.Root {open} onOpenChange={change}>
  <Dialog.Trigger>
    {#snippet child({ props })}<Button {...props} variant="outline" size="sm" disabled={busy}>
        <UsersRound data-icon="inline-start" />รายชื่อ
      </Button>{/snippet}
  </Dialog.Trigger>
  <Dialog.Content class="max-h-[90dvh] grid-cols-1 overflow-y-auto sm:max-w-2xl">
    <Dialog.Header>
      <Dialog.Title>รายชื่อห้อง {room.class_code}</Dialog.Title>
      <Dialog.Description>{room.offering_code} · ภาคเรียน {room.term_code}</Dialog.Description>
    </Dialog.Header>
    {#if selected}
      <p>ยืนยันระงับบัญชีของ {selected.display_name} ({selected.student_code}) ในโรงเรียนนี้หรือไม่</p>
      <Dialog.Footer>
        <Button variant="outline" disabled={busy} onclick={() => (selected = undefined)}>ยกเลิก</Button>
        <Button
          variant="destructive"
          disabled={busy}
          onclick={() =>
            perform(async () => {
              const id = selected?.id
              await api('suspend', { id })
              students = students?.filter((s) => s.id !== id)
              selected = undefined
              toast.success('ระงับบัญชีแล้ว')
              await refresh()
            })}
        >
          ยืนยันระงับ
        </Button>
      </Dialog.Footer>
    {/if}
    {#if students}
      <div hidden={!!selected}>
        <Grid
          rows={students}
          label="ผู้เรียน"
          headers={admin ? ['รหัส', 'ชื่อผู้เรียน', 'จัดการ'] : ['รหัส', 'ชื่อผู้เรียน']}
          search={(s) => s.student_code + ' ' + s.display_name}
        >
          {#snippet children(s)}
            <Table.Cell>{s.student_code}</Table.Cell><Table.Cell>{s.display_name}</Table.Cell>
            {#if admin}<Table.Cell>
                <div class="flex gap-2">
                  <Button
                    size="sm"
                    disabled={busy}
                    onclick={() =>
                      perform(async () => {
                        const { token } = await api('invite', { id: s.id })
                        if (open) invite = s.display_name + ' · รหัสเชิญ 30 นาที ' + token
                      })}
                  >
                    ออกรหัส
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={busy}
                    onclick={() => {
                      invite = ''
                      selected = s
                    }}
                  >
                    ระงับ
                  </Button>
                </div>
              </Table.Cell>{/if}
          {/snippet}
        </Grid>
      </div>
    {:else if busy}<Skeleton class="h-32" />{/if}
    {#if invite}<p role="status" class="rounded-md bg-secondary p-3 text-secondary-foreground">
        {invite}
      </p>{/if}
    {#if error}<p role="alert">{error}</p>{/if}
  </Dialog.Content>
</Dialog.Root>
