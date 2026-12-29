<script lang="ts">
  import StudentHome from '$lib/learning/StudentHome.svelte'
  import Dashboard from '$lib/office/Dashboard.svelte'
  import { isStaff } from '$lib/office/navigation'
  import type { PageProps } from './$types'
  let { data }: PageProps = $props()
  let user = $derived(data.user)
</script>

{#if isStaff(user.role)}
  {#key user.id}<Dashboard {user} />{/key}
{:else if user.role === 'STUDENT'}
  <StudentHome />
{/if}
