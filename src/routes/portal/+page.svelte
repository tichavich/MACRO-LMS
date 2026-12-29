<script lang="ts">
  import StudentHome from '$lib/learning/StudentHome.svelte'
  import Identity from '$lib/office/Identity.svelte'
  import Dashboard from '$lib/office/Dashboard.svelte'
  import { isStaff } from '$lib/office/navigation'
  import type { Unit, Room, Person } from '$lib/office/types'
  import { api, message } from '$lib/api'
  import { onMount } from 'svelte'
  import type { PageProps } from './$types'
  let { data }: PageProps = $props()
  let user = $derived(data.user)
  let children = $state<Person[]>([]),
    rooms = $state<Room[]>([]),
    runs = $state<Unit[]>([]),
    info = $state('')
  onMount(() => {
    if (user.role !== 'GUARDIAN') return
    void (async () => {
      try {
        const home = await api('home')
        rooms = home.rooms
        runs = await api('runs')
        children = home.children
      } catch (e) {
        info = message(e)
      }
    })()
  })
</script>

{#if isStaff(user.role)}
  {#key user.id}<Dashboard {user} />{/key}
{:else if user.role === 'STUDENT'}
  <StudentHome />
{:else}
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
    <p>{user.display_name} · {user.code} · {user.role}</p>
    {#if user.role === 'GUARDIAN'}<Identity current={user.id} />{/if}
    {#each children as child}<section class="card">{child.display_name}</section>{/each}
    <div class="grid gap-4 md:grid-cols-2">
      {#each rooms as r}<section class="card stack">
          <h2>{r.offering_code} · {r.class_code}</h2>
          {#each runs.filter((x) => x.class_id === r.id) as unit}<a
              class="btn"
              href={'/learn/' + unit.id}
            >
              {unit.design.title} · {unit.due}
            </a>{/each}
        </section>{/each}
    </div>
    <p role="alert">{info}</p>
  </div>{/if}
