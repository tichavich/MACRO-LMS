<script lang="ts">
  import '@fontsource/ibm-plex-sans-thai/400.css'
  import '@fontsource/ibm-plex-sans-thai/600.css'
  import '@fontsource/ibm-plex-sans-thai/700.css'
  import './app.css'
  import { BookOpen, ArrowUpRight } from '@lucide/svelte'
  let { children } = $props()
</script>

<svelte:head><title>MACRO LMS · ห้องเรียนของเรา</title></svelte:head>
<header class="bg-white border-b border-black/10">
  <nav class="wrap flex items-center justify-between py-4 gap-3">
    <a class="flex items-center gap-2 text-xl font-bold" href="/">
      <BookOpen size={30} />MACRO<span class="font-normal">LMS</span>
    </a>
    <a class="flex items-center gap-1 font-semibold" href="/portal">
      ห้องของฉัน <ArrowUpRight size={18} />
    </a>
  </nav>
</header>
<main class="wrap py-7">{@render children()}</main>
