<script lang="ts">
  import '@fontsource/ibm-plex-sans-thai/400.css'
  import '@fontsource/ibm-plex-sans-thai/600.css'
  import '@fontsource/ibm-plex-sans-thai/700.css'
  import './app.css'
  import Shell from '$lib/learning/Shell.svelte'
  import Workspace from '$lib/office/Workspace.svelte'
  import { isStaff, type Viewer } from '$lib/office/navigation'
  let viewer = $derived((page.data as { user?: Viewer }).user)
  import './public.css'
  import { LogIn, Menu, X, School } from '@lucide/svelte'
  import { page } from '$app/state'
  import { afterNavigate } from '$app/navigation'
  let { children } = $props()
  import { tick } from 'svelte'
  import { api, scope } from '$lib/api'
  $effect(() => {
    const current = viewer
    if (!current?.id) return
    scope(current.id)
    let busy = false,
      done = false
    async function check() {
      if (busy) return
      busy = true
      try {
        if (!done) await api('session')
      } catch {
        /* api redirects revoked sessions */
      } finally {
        busy = false
      }
    }
    const timer = setInterval(check, 10000)
    window.addEventListener('focus', check)
    return () => {
      done = true
      scope('')
      clearInterval(timer)
      window.removeEventListener('focus', check)
    }
  })
  let toggle = $state<HTMLButtonElement>(),
    nav = $state<HTMLElement>()
  async function toggleMenu() {
    open = !open
    await tick()
    if (open) nav?.querySelector('a')?.focus()
    else toggle?.focus()
  }
  let open = $state(false)
  let path = $derived(page.url.pathname)
  const links = [
    ['/', 'หน้าแรก'],
    ['/courses', 'หลักสูตรทั้งหมด'],
    ['/about', 'เกี่ยวกับ MACRO'],
  ]
  let site = $derived(
    links.some(([href]) => path === href) || path.startsWith('/courses/') || path === '/try',
  )
  afterNavigate(() => (open = false))
</script>

<svelte:head><title>MACRO LMS · ห้องเรียนของเรา</title></svelte:head>
<svelte:window
  onkeydown={(e) => {
    if (open && e.key === 'Escape') void toggleMenu()
  }}
/>
{#if viewer && isStaff(viewer.role)}
  <Workspace user={viewer}>{@render children()}</Workspace>
{:else if (viewer?.role === 'STUDENT' && (path === '/portal' || path.startsWith('/learn/'))) || (viewer?.role === 'GUARDIAN' && path === '/guardian')}
  {#key viewer.id}<Shell user={viewer}>{@render children()}</Shell>{/key}
{:else}
  <header class="mast">
    <div class="wrap mast-inner">
      <a href="/" class="brand">
        <img src="/icon.svg" width="42" height="42" alt="" />MACRO <span>LMS</span>
      </a>
      <nav bind:this={nav} id="navigation" class={['primary', open && 'expanded']} aria-label="เมนูหลัก">
        {#each links as [href, title]}<a
            {href}
            aria-current={path === href || (href === '/courses' && path.startsWith('/courses/'))
              ? 'page'
              : undefined}
          >
            {title}
          </a>{/each}
        {#if site}<a href="/portal" class="mobile-room">ห้องของฉัน</a>{/if}
      </nav>
      <div class="header-actions">
        <a class="myroom" href="/portal"><School size={19} />ห้องของฉัน</a>
        {#if site}<a class="btn signin" href="/login"><LogIn size={18} />เข้าสู่ระบบ</a>{/if}
        <button
          bind:this={toggle}
          class="menu"
          aria-controls="navigation"
          aria-label={open ? 'ปิดเมนู' : 'เปิดเมนู'}
          aria-expanded={open}
          onclick={toggleMenu}
        >
          {#if open}<X />{:else}<Menu />{/if}
        </button>
      </div>
    </div>
  </header>
  <main class={['wrap', site ? 'public-page' : 'py-7']}>{@render children()}</main>
  {#if site}
    <footer>
      <div class="wrap">
        <a href="/" class="brand">
          <img width="30" height="30" src="/icon.svg" alt="" />MACRO <span>LMS</span>
        </a>
        <a href="/try">ทดลองเรียนเรื่องเศษส่วน</a><a href="/portal">ห้องเรียนของฉัน</a>
      </div>
    </footer>
  {/if}
{/if}
