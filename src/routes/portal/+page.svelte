<script lang="ts">
  import Registry from '$lib/Registry.svelte'
  import { api, message } from '$lib/api'
  import { onMount } from 'svelte'
  import type { PageProps } from './$types'
  let { data }: PageProps = $props()
  let user = $derived(data.user)
  let office = $derived(['ADMIN', 'REGISTRAR'].includes(user.role))
  type Person = { id: string; display_name: string; student_code: string }
  let alerts = $state<{ run_id: string; phase: string; display_name: string }[]>([]),
    rights = $state<
      {
        display_name: string
        role: string
        active: number
        class_code: string
        can_confirm: number
        can_export: number
      }[]
    >([])
  let runs = $state<{ id: string; class_id: string; design: { title: string }; due: string }[]>([])
  let rooms = $state<{ id: string; class_code: string; offering_code: string }[]>([]),
    children = $state<Person[]>([]),
    students = $state<Person[]>([]),
    info = $state(''),
    csv = $state(''),
    preview = $state<{ id: string; entries: { student: string; name: string; active: boolean }[] }>()
  async function run(fn: () => Promise<void>) {
    info = ''
    try {
      await fn()
    } catch (e) {
      info = message(e)
    }
  }
  onMount(() => {
    void run(async () => {
      const home = await api('home')
      rooms = home.rooms
      alerts = home.alerts
      rights = home.rights
      runs = await api('runs')
      children = home.children
    })
  })
</script>

<div class="stack">
  <div class="row justify-between">
    <h1>ห้องของฉัน</h1>
    <button
      class="soft"
      onclick={async () => {
        await api('logout')
        location.replace('/login')
      }}
    >
      ออกจากระบบ
    </button>
  </div>
  {#if alerts.length}<section class="card stack">
      <h2>ติดตามผู้เรียนที่ทำงานได้เกิน 5 วันเรียน</h2>
      {#each alerts as item}<a class="btn soft" href={'/learn/' + item.run_id}>
          {item.display_name} · ขั้น {item.phase}
        </a>{/each}
    </section>{/if}
  {#if rights.length}<details class="card stack">
      <summary>รายงานสิทธิ์ในโรงเรียน</summary>{#each rights as r}<p>
          {r.display_name} · {r.role} · {r.class_code ?? '–'}
          {r.active ? '' : 'ระงับ'}
          {r.can_confirm ? 'รับรองผล' : ''}
          {r.can_export ? 'ส่งออก' : ''}
        </p>{/each}
    </details>{/if}
  <p>{user.display_name} · {user.code} · {user.role}</p>
  {#if user.role === 'REGISTRAR'}<Registry />{/if}
  {#if user.role === 'TEACHER'}<a class="btn" href="/studio">ออกแบบหน่วย</a>{/if}
  {#if user.role === 'TEACHER' || user.role === 'ADMIN'}<a class="btn soft" href="/portal/catalog">
      จัดการหลักสูตรสาธารณะ
    </a>{/if}
  {#each children as child}<section class="card">{child.display_name}</section>{/each}
  <div class="grid gap-4 md:grid-cols-2">
    {#each rooms as r}<section class="card stack">
        <h2>{r.offering_code} · {r.class_code}</h2>
        {#each runs.filter((x) => x.class_id === r.id) as unit}<a class="btn" href={'/learn/' + unit.id}>
            {unit.design.title} · {unit.due}
          </a>{/each}
        {#if office || user.role === 'TEACHER'}<button
            onclick={() =>
              run(async () => {
                students = await api('roster', { id: r.id })
              })}
          >
            รายชื่อ
          </button>{/if}
      </section>{/each}
  </div>
  {#each students as s}<div class="row">
      {s.student_code} · {s.display_name}
      {#if user.role === 'ADMIN'}<button
          class="soft"
          onclick={() =>
            run(async () => {
              info = 'รหัสเชิญ 30 นาที ' + (await api('invite', { id: s.id })).token
            })}
        >
          ออกรหัส
        </button>
        <button
          class="soft"
          onclick={() =>
            run(async () => {
              if (confirm('ระงับ ' + s.display_name + ' หรือไม่')) {
                await api('suspend', { id: s.id })
                students = students.filter((x) => x.id !== s.id)
              }
            })}
        >
          ระงับ
        </button>{/if}
    </div>{/each}
  {#if office}<section class="card stack">
      <h2>นำเข้ารายชื่อ</h2>
      <input
        type="file"
        aria-label="ไฟล์ CSV"
        accept=".csv"
        onchange={async (e) => {
          csv = (await e.currentTarget.files?.[0]?.text()) ?? ''
          preview = undefined
        }}
      />
      <label>
        เนื้อหา CSV<textarea bind:value={csv} oninput={() => (preview = undefined)}></textarea>
      </label>
      <button
        onclick={() =>
          run(async () => {
            preview = await api('preview', { csv })
          })}
      >
        ตรวจข้อมูล
      </button>
      {#if preview}{#each preview.entries as row}<p>
            {row.student}
            {row.name} · {row.active ? 'เข้าเรียน' : 'ถอน'}
          </p>{/each}
        <button
          onclick={() =>
            run(async () => {
              await api('import', { id: preview?.id })
              preview = undefined
              students = []
              info = 'นำเข้าสำเร็จ'
            })}
        >
          ยืนยันนำเข้า
        </button>{/if}
    </section>{/if}
  <p role="alert">{info}</p>
</div>
