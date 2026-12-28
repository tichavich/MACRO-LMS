<script lang="ts">
  import * as Sidebar from '$lib/components/ui/sidebar'
  import { Globe, LogOut, Building2, X } from '@lucide/svelte'
  import { afterNavigate } from '$app/navigation'
  import { api, message } from '$lib/api'
  import { toast } from 'svelte-sonner'
  import { roles, type navigation, type Viewer } from './navigation'
  let { links, active, user }: { links: ReturnType<typeof navigation>; active?: string; user: Viewer } =
    $props()
  const sidebar = Sidebar.useSidebar()
  afterNavigate(() => sidebar.setOpenMobile(false))
  async function logout() {
    try {
      await api('logout')
      location.replace('/login')
    } catch (e) {
      toast.error(message(e))
    }
  }
</script>

<Sidebar.Root>
  <nav aria-label="เมนูหลัก" class="flex h-full min-h-0 flex-col">
    <Sidebar.Header class="p-5">
      <div class="flex items-center gap-2">
        <img src="/icon.svg" width="38" height="38" alt="" />
        <span class="text-xl font-bold tracking-tight">
          MACRO <span class="text-sidebar-primary">LMS</span>
        </span>
        {#if sidebar.isMobile}<Sidebar.MenuButton
            class="ml-auto w-fit"
            aria-label="ปิดเมนู"
            onclick={() => sidebar.setOpenMobile(false)}
          >
            <X />
          </Sidebar.MenuButton>{/if}
      </div>
    </Sidebar.Header>
    <Sidebar.Separator />
    <Sidebar.Content>
      <Sidebar.Group class="p-3">
        <Sidebar.GroupLabel>เมนู{roles[user.role]}</Sidebar.GroupLabel>
        <Sidebar.GroupContent>
          <Sidebar.Menu>
            {#each links as item}
              <Sidebar.MenuItem>
                <Sidebar.MenuButton isActive={active === item.href}>
                  {#snippet child({ props })}<a
                      {...props}
                      href={item.href}
                      aria-current={active === item.href ? 'page' : undefined}
                    >
                      <item.icon /><span>{item.label}</span>
                    </a>{/snippet}
                </Sidebar.MenuButton>
              </Sidebar.MenuItem>
            {/each}
          </Sidebar.Menu>
        </Sidebar.GroupContent>
      </Sidebar.Group>
    </Sidebar.Content>
    <Sidebar.Footer class="p-3">
      <Sidebar.Menu>
        <Sidebar.MenuItem>
          <Sidebar.MenuButton>
            {#snippet child({ props })}<a {...props} href="/"><Globe />เว็บไซต์โรงเรียน</a>{/snippet}
          </Sidebar.MenuButton>
        </Sidebar.MenuItem>
        <Sidebar.MenuItem>
          <Sidebar.MenuButton onclick={logout}><LogOut />ออกจากระบบ</Sidebar.MenuButton>
        </Sidebar.MenuItem>
      </Sidebar.Menu>
      <Sidebar.Separator />
      <div class="flex items-center gap-3 p-3 text-sm">
        <Building2 class="size-5" />
        <div>
          <div class="text-xs text-sidebar-foreground/80">รหัสโรงเรียน</div>
          {user.code}
        </div>
      </div>
    </Sidebar.Footer>
  </nav>
</Sidebar.Root>
