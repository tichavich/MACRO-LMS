<script lang="ts">
  import { BookOpen, Clock3, UserRound, CheckCircle2, ArrowRight } from '@lucide/svelte'
  import type { PageProps } from './$types'
  let { data }: PageProps = $props()
  let c = $derived(data.course)
</script>

<svelte:head><title>{c.title} · MACRO LMS</title></svelte:head>
<div class="crumb"><a href="/">หน้าแรก</a> / <a href="/courses">หลักสูตรทั้งหมด</a> / {c.title}</div>
<section class="course-intro">
  <img src={'/art/' + c.cover + '.svg'} alt="" />
  <div>
    <div class="subject">{c.subject}　·　{c.grade}</div>
    <h1>{c.title}</h1>
    <p>{c.summary}</p>
    <div class="stats">
      <span><UserRound size={19} />{c.instructor}</span><span>
        <Clock3 size={18} />{c.hours} ชั่วโมง
      </span><span><BookOpen size={19} />{c.units.length} หน่วย</span>
    </div>
    <a class="btn" href="/portal">ไปห้องของฉัน <ArrowRight size={18} /></a>
  </div>
</section>
<div class="course-details">
  <div>
    <section class="card">
      <h2>จุดประสงค์การเรียนรู้</h2>
      {#each c.goals as goal}<p class="goal"><CheckCircle2 size={20} />{goal}</p>{/each}
    </section>
    <section class="card">
      <h2>เกณฑ์การประเมิน</h2>
      <p>{c.assessment}</p>
    </section>
  </div>
  <section class="card">
    <h2>หน่วยการเรียนรู้</h2>
    <ol>
      {#each c.units as unit, i}<li><b>{String(i + 1).padStart(2, '0')}</b>{unit}</li>{/each}
    </ol>
  </section>
</div>
