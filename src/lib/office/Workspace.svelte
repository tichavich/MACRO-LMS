<script lang="ts">
  import { onMount, type Snippet } from 'svelte'
  import { page } from '$app/state'
  import { Moon, Sun, School } from '@lucide/svelte'
  import * as Sidebar from '$lib/components/ui/sidebar'
  import * as Breadcrumb from '$lib/components/ui/breadcrumb'
  import * as Avatar from '$lib/components/ui/avatar'
  import { Button } from '$lib/components/ui/button'
  import { Separator } from '$lib/components/ui/separator'
  import { Toaster } from '$lib/components/ui/sonner'
  import { navigation, roles, type Viewer } from './navigation'
  import Nav from './Nav.svelte'
  let { user, children }: { user: Viewer; children: Snippet } = $props()
  const links = $derived(navigation(user.role))
  const active = $derived(links.find((x) => x.href === page.url.pathname + page.url.search))
  let dark = $state(false),
    open = $state(true)
  function theme(value: boolean) {
    dark = value
    document.documentElement.classList.toggle('dark', dark)
    try {
      localStorage.setItem('macro-staff-theme', dark ? 'dark' : 'light')
    } catch {}
  }
  onMount(() => {
    open = !document.cookie.split('; ').includes('sidebar_state=false')
    try {
      theme(localStorage.getItem('macro-staff-theme') === 'dark')
    } catch {}
    return () => document.documentElement.classList.remove('dark')
  })
</script>

<Sidebar.Provider class="staff" bind:open>
  <Nav {links} active={active?.href} {user} />
  <Sidebar.Inset class="min-w-0">
    <div class="flex h-16 items-center gap-3 border-b bg-card px-4 lg:px-8">
      <Sidebar.Trigger aria-label="เปิดหรือปิดเมนู" />
      <Separator orientation="vertical" class="max-h-5" />
      <Breadcrumb.Root aria-label="เส้นทางหน้า">
        <Breadcrumb.List>
          <Breadcrumb.Item class="hidden lg:block">
            <Breadcrumb.Link href="/portal">พื้นที่ทำงาน</Breadcrumb.Link>
          </Breadcrumb.Item>
          <Breadcrumb.Separator class="hidden lg:block" />
          <Breadcrumb.Item>
            <Breadcrumb.Page>
              {active?.label ?? (page.url.pathname.startsWith('/learn/') ? 'จัดการชั้นเรียน' : 'ภาพรวม')}
            </Breadcrumb.Page>
          </Breadcrumb.Item>
        </Breadcrumb.List>
      </Breadcrumb.Root>
      <div class="ml-auto flex items-center gap-3">
        <Button
          variant="ghost"
          size="icon"
          aria-label={dark ? 'ใช้โหมดสว่าง' : 'ใช้โหมดมืด'}
          onclick={() => theme(!dark)}
        >
          {#if dark}<Sun />{:else}<Moon />{/if}
        </Button>
        <Separator orientation="vertical" class="max-h-6" />
        <Avatar.Root><Avatar.Fallback><School /></Avatar.Fallback></Avatar.Root>
        <div class="hidden text-sm sm:block">
          <div class="max-w-44 truncate font-semibold">{user.display_name}</div>
          <div class="text-xs text-muted-foreground">{roles[user.role]}</div>
        </div>
      </div>
    </div>
    <div class="mx-auto w-full max-w-[1440px] p-4 sm:p-6 lg:p-8">{@render children()}</div>
  </Sidebar.Inset>
</Sidebar.Provider>
<Toaster theme={dark ? 'dark' : 'light'} position="bottom-right" />
