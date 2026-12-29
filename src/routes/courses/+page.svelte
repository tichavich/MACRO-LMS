<script lang="ts">
  import { page } from '$app/state'
  import { goto } from '$app/navigation'
  import { Search, SlidersHorizontal, RotateCcw } from '@lucide/svelte'
  import CourseCard from '$lib/CourseCard.svelte'
  import type { PageProps } from './$types'
  let { data }: PageProps = $props()
  const filters = [
    ['grade', 'ระดับชั้น', 'ทุกระดับชั้น'],
    ['subject', 'กลุ่มสาระ', 'ทุกกลุ่มสาระ'],
    ['instructor', 'ผู้สอน', 'ผู้สอนทั้งหมด'],
  ] as const
  const params = $derived(page.url.searchParams)
  const text = (s: string) => s.normalize().trim().toLocaleLowerCase('th')
  const q = $derived(text(params.get('q') ?? ''))
  const results = $derived(
    data.courses.filter(
      (c) =>
        filters.every(([key]) => !params.get(key) || params.get(key) === c[key]) &&
        text([c.title, c.subject, c.grade, c.instructor, c.summary, ...c.units].join(' ')).includes(q),
    ),
  )
  function search(form: HTMLFormElement) {
    const query = new URLSearchParams()
    for (const [key, value] of new FormData(form))
      if (String(value).trim()) query.set(key, String(value).trim())
    void goto('/courses?' + query, { noScroll: true, keepFocus: true })
  }
</script>

<svelte:head><title>หลักสูตรทั้งหมด · MACRO LMS</title></svelte:head>
<div class="crumb"><a href="/">หน้าแรก</a> / หลักสูตรทั้งหมด</div>
<h1>หลักสูตรทั้งหมด</h1>
<form
  class="filterbox"
  action="/courses"
  onsubmit={(e) => {
    e.preventDefault()
    search(e.currentTarget)
  }}
>
  <div class="searchbox">
    <Search /><input
      aria-label="ค้นหาหลักสูตร"
      name="q"
      type="search"
      value={params.get('q') ?? ''}
      maxlength="100"
      placeholder="ค้นหาหลักสูตร วิชา หรือผู้สอน"
    /><button>ค้นหา</button>
  </div>
  <div class="filters">
    <SlidersHorizontal size={20} />
    {#each filters as [key, label, all]}
      <label>
        <span class="sr-only">{label}</span><select
          name={key}
          value={params.get(key) ?? ''}
          onchange={(e) => search(e.currentTarget.form!)}
        >
          <option value="">{all}</option>
          {#each [...new Set(data.courses.map((c) => c[key]))].sort( (a, b) => a.localeCompare( b, 'th', { numeric: true } ) ) as choice}<option
              value={choice}
            >
              {choice}
            </option>{/each}
        </select>
      </label>
    {/each}
    <a href="/courses"><RotateCcw size={16} /> ล้างตัวกรอง</a>
  </div>
</form>
<div class="section-heading"><h2 aria-live="polite">พบ {results.length} หลักสูตร</h2></div>
<div class="course-grid">
  {#each results as course (course.id)}<CourseCard {course} />{/each}
</div>
{#if !results.length}<div class="empty">
    <p>ไม่พบหลักสูตรที่ตรงกับการค้นหา</p>
    <a href="/courses">ดูหลักสูตรทั้งหมด</a>
  </div>{/if}
