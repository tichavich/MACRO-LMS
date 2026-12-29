<script lang="ts">
  import { onMount } from 'svelte'
  import { api, message } from '$lib/api'
  import { roles } from '$lib/office/navigation'
  // Prevent a native form submission before the login handler is attached.
  let ready = $state(false)
  onMount(() => {
    ready = true
  })
  let choices = $state<{ id: string; name: string; role: string; code: string }[]>([]),
    member = $state('')
  let login = $state(''),
    password = $state(''),
    token = $state(''),
    error = $state(''),
    activate = $state(false)
  async function submit(event: SubmitEvent) {
    event.preventDefault()
    try {
      if (activate) {
        await api('activate', { password, token })
        activate = false
        error = 'ตั้งรหัสผ่านแล้ว กรุณาเข้าสู่ระบบ'
      } else {
        const result = await api('login', { login, password, member: member || undefined })
        if (result.choices) {
          choices = result.choices
          error = ''
          return
        }
        location.assign('/portal')
      }
    } catch (e) {
      error = message(e)
    }
  }
</script>

<form class="card stack max-w-md mx-auto" onsubmit={submit}>
  <h1>{activate ? 'ตั้งรหัสผ่าน' : 'เข้าสู่ระบบ'}</h1>
  {#if choices.length}
    <label>
      โรงเรียนและบทบาท<select required bind:value={member}>
        <option value="">กรุณาเลือก</option>{#each choices as x}<option value={x.id}>
            {x.name} ({x.code}) · {roles[x.role]}
          </option>{/each}
      </select>
    </label>
  {:else}
    {#if activate}<label>
        รหัสใช้ครั้งเดียว<input disabled={!ready} required bind:value={token} />
      </label>{:else}
      <label>
        ชื่อผู้ใช้<input disabled={!ready} required autocomplete="username" bind:value={login} />
      </label>{/if}
    <label>
      รหัสผ่าน<input
        disabled={!ready}
        required
        minlength={activate ? 12 : 1}
        type="password"
        autocomplete={activate ? 'new-password' : 'current-password'}
        bind:value={password}
      />
    </label>
  {/if}
  <p role="alert">{error}</p>
  <button disabled={!ready}>{activate ? 'บันทึก' : 'เข้าสู่ระบบ'}</button>
  <button
    disabled={!ready}
    type="button"
    class="soft"
    onclick={() => {
      if (choices.length) {
        choices = []
        member = ''
        password = ''
      } else activate = !activate
      error = ''
    }}
  >
    {activate || choices.length ? 'กลับ' : 'ใช้รหัสเชิญ'}
  </button>
</form>
