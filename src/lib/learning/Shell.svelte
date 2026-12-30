<script lang="ts">
  import { onMount, type Snippet } from 'svelte'
  import { Moon, Sun, LogOut, School } from '@lucide/svelte'
  import { Button } from '$lib/components/ui/button'
  import { api, message } from '$lib/api'
  import type { Viewer } from '$lib/office/navigation'
  let { user, children }: { user: Viewer; children: Snippet } = $props()
  let dark = $state(false),
    err = $state('')
  function theme(value: boolean) {
    dark = value
    document.documentElement.classList.toggle('dark', value)
    try {
      localStorage.setItem('macro-learning-theme', value ? 'dark' : 'light')
    } catch {}
  }
  onMount(() => {
    try {
      theme(localStorage.getItem('macro-learning-theme') === 'dark')
    } catch {}
    return () => document.documentElement.classList.remove('dark')
  })
  async function logout() {
    try {
      await api('logout')
      location.replace('/login')
    } catch (e) {
      err = message(e)
    }
  }
</script>

<div class="learner min-h-screen">
  <a class="sr-only focus:not-sr-only" href="#content">ข้ามไปยังเนื้อหา</a>
  <header class="border-b bg-card">
    <div class="wrap flex flex-wrap items-center gap-2 py-3 sm:gap-5">
      <a
        href="/"
        aria-label="MACRO LMS หน้าแรก"
        class="flex items-center gap-2 text-lg font-bold tracking-tight"
      >
        <img src="/icon.svg" width="36" height="36" alt="" /><span class="hidden sm:inline">
          MACRO <span class="text-primary">LMS</span>
        </span>
      </a>
      <a
        href={user.role === 'GUARDIAN' ? '/guardian' : '/portal'}
        class="flex min-h-11 items-center gap-2 font-semibold text-primary"
      >
        <School size={18} class="hidden sm:block" />{user.role === 'GUARDIAN' ? 'ครอบครัว' : 'ห้องของฉัน'}
      </a>
      <div class="order-last w-full min-w-0 text-sm md:order-none md:ml-auto md:w-auto md:text-right">
        <b>{user.display_name}</b><span class="md:hidden"> · </span>
        <p class="inline text-muted-foreground md:block">
          {user.role === 'GUARDIAN' ? 'ผู้ปกครอง' : 'นักเรียน'} · {user.code}
        </p>
      </div>
      <div class="ml-auto flex gap-1 md:ml-0">
        <Button
          variant="outline"
          size="icon"
          class="size-11"
          aria-label={dark ? 'ใช้โหมดสว่าง' : 'ใช้โหมดมืด'}
          onclick={() => theme(!dark)}
        >
          {#if dark}<Sun />{:else}<Moon />{/if}
        </Button>
        <Button variant="ghost" class="h-11 px-3" aria-label="ออกจากระบบ" onclick={logout}>
          <LogOut /><span class="hidden sm:inline">ออกจากระบบ</span>
        </Button>
      </div>
    </div>
  </header>
  <main class="wrap py-6 sm:py-9" id="content">
    {#if err}<p role="alert">{err}</p>{/if}
    {@render children()}
  </main>
</div>
