<script lang="ts">
  import { api, message } from '$lib/api'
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
        await api('login', { login, password })
        location.assign('/portal')
      }
    } catch (e) {
      error = message(e)
    }
  }
</script>

<form class="card stack max-w-md mx-auto" onsubmit={submit}>
  <h1>{activate ? 'ตั้งรหัสผ่าน' : 'เข้าสู่ระบบ'}</h1>
  {#if activate}<label>รหัสใช้ครั้งเดียว<input required bind:value={token} /></label>{:else}
    <label>ชื่อผู้ใช้<input required autocomplete="username" bind:value={login} /></label>{/if}
  <label>
    รหัสผ่าน<input
      required
      minlength={activate ? 12 : 1}
      type="password"
      autocomplete={activate ? 'new-password' : 'current-password'}
      bind:value={password}
    />
  </label>
  <p role="alert">{error}</p>
  <button>{activate ? 'บันทึก' : 'เข้าสู่ระบบ'}</button>
  <button
    type="button"
    class="soft"
    onclick={() => {
      activate = !activate
      error = ''
    }}
  >
    {activate ? 'กลับ' : 'ใช้รหัสเชิญ'}
  </button>
</form>
