<script lang="ts">
  import { onMount } from 'svelte'
  import { api, message } from '$lib/api'
  import * as Card from '$lib/components/ui/card'
  import { Button } from '$lib/components/ui/button'
  let revision = $state(-1),
    access = $state<number>(),
    imports = $state<number>(),
    hold = $state(true),
    busy = $state(false),
    notice = $state(''),
    dirty = $state(false),
    confirmed = $state(false)
  let preview = $state<{
    digest: string
    total: number
    counts: { sessions: number; invites: number; consents: number; imports: number }
  }>()
  function reset() {
    dirty = true
    preview = undefined
    confirmed = false
  }
  async function act(action: 'read' | 'save' | 'preview' | 'apply') {
    if (busy) return
    busy = true
    notice = ''
    const digest = preview?.digest
    preview = undefined
    try {
      const r = await api('retention', { action, revision, access, imports, hold, digest, confirmed })
      if (action === 'apply') notice = 'ล้างข้อมูลแล้ว ' + r.total + ' รายการ'
      else if (action === 'preview') {
        if (revision !== r.revision) throw Error('นโยบายเปลี่ยนแล้ว กรุณาโหลดหน้าใหม่')
        preview = r
      } else {
        revision = r.revision
        if (action === 'read') {
          access = r.access
          imports = r.imports
          hold = r.hold
        } else notice = 'บันทึกนโยบายแล้ว'
        dirty = false
      }
    } catch (e) {
      notice = message(e)
    } finally {
      busy = false
      confirmed = false
    }
  }
  onMount(() => {
    void act('read')
  })
</script>

<Card.Root>
  <Card.Header>
    <Card.Title>อายุข้อมูลของโรงเรียน</Card.Title>
    <Card.Description>
      ใช้ระยะที่โรงเรียนอนุมัติ 1–3650 วัน การบันทึกไม่ลบข้อมูล ตรวจครั้งละไม่เกิน 500 รายการต่อประเภท
    </Card.Description>
  </Card.Header>
  <Card.Content>
    <fieldset class="grid gap-4" disabled={busy || revision < 0}>
      <div class="grid gap-4 sm:grid-cols-2">
        <label>
          เก็บหลังสิทธิ์เข้าใช้หมดอายุ (วัน)<input
            class="w-full"
            type="number"
            min="1"
            max="3650"
            bind:value={access}
            oninput={reset}
          />
        </label>
        <label>
          เก็บสำเนานำเข้ารายชื่อ (วัน)<input
            class="w-full"
            type="number"
            min="1"
            max="3650"
            bind:value={imports}
            oninput={reset}
          />
        </label>
      </div>
      <label>
        <input type="checkbox" bind:checked={hold} onchange={reset} /> ระงับการล้างข้อมูลตามนโยบายนี้
      </label>
      <div class="flex flex-wrap gap-2">
        <Button disabled={!dirty || !access || !imports} onclick={() => act('save')}>บันทึกนโยบาย</Button>
        <Button variant="outline" disabled={dirty || !revision} onclick={() => act('preview')}>
          ตรวจรายการหมดอายุ
        </Button>
      </div>
      {#if preview}
        <p>
          เซสชัน {preview.counts.sessions} · รหัสเชิญ {preview.counts.invites} · รหัสเชื่อมโรงเรียน {preview
            .counts.consents} · สำเนานำเข้า {preview.counts.imports}
        </p>
        {#if preview.total && !hold}
          <label>
            <input type="checkbox" bind:checked={confirmed} /> ยืนยันลบข้อมูลชั่วคราวถาวร โดยเก็บรายชื่อที่นำเข้าแล้ว ผลงาน
            และคะแนนไว้
          </label>
          <Button variant="destructive" disabled={!confirmed} onclick={() => act('apply')}>
            ล้าง {preview.total} รายการ
          </Button>
        {/if}
      {/if}
    </fieldset>
    <p role="status">{notice}</p>
  </Card.Content>
</Card.Root>
