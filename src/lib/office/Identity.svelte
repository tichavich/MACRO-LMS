<script lang="ts">
  import Form from './admin/Form.svelte'
  import { api, message } from '$lib/api'
  import { roles } from './navigation'
  import { Button } from '$lib/components/ui/button'
  let { current }: { current: string } = $props()
  let choices = $state<{ id: string; code: string; name: string; role: string }[]>([]),
    error = $state(''),
    secret = $state('')
  async function load() {
    try {
      choices = await api('identities')
    } catch (e) {
      error = message(e)
    }
  }
  async function select(member: string) {
    try {
      await api('switch', { member })
      location.replace('/portal')
    } catch (e) {
      error = message(e)
    }
  }
</script>

<details
  class="min-w-0 rounded-lg border p-4"
  ontoggle={(e) => {
    if (e.currentTarget.open) void load()
    else secret = ''
  }}
>
  <summary class="cursor-pointer font-semibold">โรงเรียนและบทบาทของฉัน</summary>
  <div class="mt-4 grid min-w-0 gap-3">
    {#each choices as m}
      <Button
        disabled={m.id === current}
        variant="outline"
        class="h-auto justify-start whitespace-normal text-left break-all"
        onclick={() => select(m.id)}
      >
        {m.name} ({m.code}) · {roles[m.role]}{m.id === current ? ' · กำลังใช้งาน' : ''}
      </Button>
    {/each}
    {#if error}<p role="alert">{error}</p>{/if}
    <Form
      title="ใช้บัญชีนี้ที่โรงเรียนอื่น"
      description="แจ้งชื่อผู้ใช้และรหัสยินยอมแก่ผู้ดูแลปลายทางเป็นการส่วนตัว รหัสใหม่จะแทนที่รหัสเดิมของบทบาทนี้ เมื่อเชื่อมสำเร็จต้องเข้าสู่ระบบใหม่"
      fields={[
        { key: 'code', label: 'รหัสโรงเรียนปลายทาง' },
        {
          key: 'role',
          label: 'บทบาทปลายทาง',
          options: Object.keys(roles)
            .filter((id) => id !== 'STUDENT')
            .map((id) => ({ id, label: roles[id] })),
        },
      ]}
      submit="ออกรหัสยินยอม"
      save={async (v) => {
        secret = (await api('consent', v)).token
      }}
    />
    {#if secret}<p class="break-all" role="status">
        ใช้ได้ครั้งเดียวภายใน 10 นาที · <span class="select-all font-mono">{secret}</span>
      </p>{/if}
  </div>
</details>
