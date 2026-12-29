<script lang="ts">
  import Retention from './Retention.svelte'
  import { onMount } from 'svelte'
  import * as Card from '$lib/components/ui/card'
  import * as Alert from '$lib/components/ui/alert'
  import { Button } from '$lib/components/ui/button'
  import { Badge } from '$lib/components/ui/badge'
  import { api } from '$lib/api'
  let { compact = false }: { compact?: boolean } = $props()
  const states = {
    UNKNOWN: 'ยังไม่มีข้อมูลรอบการทำงาน',
    STALE: 'Worker ไม่ตอบสนอง',
    FAILED: 'รอบล่าสุดมีข้อผิดพลาด',
    RUNNING: 'กำลังประมวลผล',
    OK: 'ทำงานปกติ',
  }
  type Stats = {
    jobs: {
      run_id: string
      status: 'RETRY' | 'DEAD'
      attempts: number
      failure: string
      next_at: string
    }[]
    status: keyof typeof states
    success: string | null
    started: string | null
    duration_ms: number | null
    failure: string | null
    failures: number | null
    pending: number | null
    total: number | null
    alerts: number
    last_error: 'ALERTS' | 'CLEANUP' | null
  }
  let stats = $state<Stats>(),
    busy = $state(false),
    failed = $state(false)
  const problem = $derived(failed || (stats && ['FAILED', 'STALE', 'UNKNOWN'].includes(stats.status)))
  async function load(retry?: string) {
    if (busy) return
    busy = true
    try {
      stats = await api('monitor', retry ? { retry } : {})
      failed = false
    } catch {
      failed = true
      stats = undefined
    } finally {
      busy = false
    }
  }
  onMount(() => {
    void load()
    const timer = setInterval(() => {
      if (!document.hidden) void load()
    }, 30000)
    const refresh = () => void load()
    window.addEventListener('focus', refresh)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', refresh)
    }
  })
</script>

{#if problem}
  <Alert.Root variant="destructive">
    <Alert.Title>{stats ? states[stats.status] : 'อ่านสถานะระบบไม่ได้'}</Alert.Title>
    <Alert.Description>
      <p>ตรวจบริการ worker และการเชื่อมต่อฐานข้อมูล หากรอบงานค้างเกิน 2 นาที ให้แจ้งผู้ติดตั้ง</p>
      {#if compact}<Button variant="outline" href="/portal?view=monitor">ตรวจสถานะระบบ</Button>{/if}
    </Alert.Description>
  </Alert.Root>
{/if}
{#if !compact}
  <div class="flex flex-wrap items-center justify-between gap-3">
    <p class="text-sm text-muted-foreground">ตรวจทุก 30 วินาทีเมื่อเปิดหน้านี้ · เวลา UTC</p>
    <Button disabled={busy} variant="outline" onclick={() => load()}>ตรวจอีกครั้ง</Button>
  </div>
  {#if stats}
    {#if stats.jobs.length}
      <Card.Root>
        <Card.Header><Card.Title>คิวงานแจ้งเตือนที่ต้องติดตาม (สูงสุด 50 งาน)</Card.Title></Card.Header>
        <Card.Content>
          {#each stats.jobs as job}
            <div class="flex flex-wrap items-center justify-between gap-2 py-2">
              <p>
                หน่วย #{job.run_id} · {job.failure === 'TIMEOUT' ? 'หมดเวลาทำงาน' : 'ตรวจแจ้งเตือนไม่สำเร็จ'} ·
                ครั้งที่ {job.attempts}
              </p>
              {#if job.status === 'DEAD'}
                <Button disabled={busy} variant="outline" onclick={() => load(job.run_id)}>
                  ลองใหม่หน่วย #{job.run_id}
                </Button>
              {:else}
                <p>ลองใหม่อัตโนมัติ {job.next_at} UTC</p>
              {/if}
            </div>
          {/each}
        </Card.Content>
      </Card.Root>
    {/if}
    <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {#each [['เว็บและฐานข้อมูล', 'เชื่อมต่อแล้ว'], ['หน่วยที่รอดำเนินการ', stats.total === null ? '—' : stats.pending + ' / ' + stats.total], ['แจ้งเตือนครูที่ยังเปิด', stats.alerts], ['งานผิดพลาดรอบนี้', stats.failures ?? '—']] as [label, value]}
        <Card.Root>
          <Card.Header>
            <Card.Description>{label}</Card.Description><Card.Title class="text-xl">{value}</Card.Title>
          </Card.Header>
        </Card.Root>
      {/each}
    </div>
    <Card.Root>
      <Card.Header>
        <Card.Title>การทำงานเบื้องหลัง</Card.Title>
        {#if !problem}<Badge variant="secondary">{states[stats.status]}</Badge>{/if}
        <Card.Description>แสดงเฉพาะโรงเรียนนี้ ตัวเลขรอดำเนินการนับหน่วยในรอบที่เริ่มแล้ว</Card.Description>
      </Card.Header>
      <Card.Content>
        <dl class="grid gap-3">
          {#each [['เริ่มรอบล่าสุด', stats.started], ['สำเร็จล่าสุด', stats.success], ['ระยะเวลารอบล่าสุด', stats.duration_ms === null ? null : stats.duration_ms + ' ms'], ['พบปัญหาล่าสุด', stats.failure], ['งานที่พบปัญหาล่าสุด', stats.last_error === 'CLEANUP' ? 'ล้างไฟล์ชั่วคราว' : stats.last_error === 'ALERTS' ? 'ตรวจแจ้งเตือนครู' : null]] as [label, value]}
            <div class="flex flex-wrap justify-between gap-2 border-b py-2">
              <dt>{label}</dt>
              <dd class="font-semibold tabular-nums">{value ?? '—'}</dd>
            </div>
          {/each}
        </dl>
      </Card.Content>
    </Card.Root>
  {/if}
  <Retention />
{/if}
