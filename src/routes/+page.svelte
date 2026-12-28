<script lang="ts">
  import { ArrowRight, Search, Sparkles, Megaphone, ChevronRight } from '@lucide/svelte'
  import CourseCard from '$lib/CourseCard.svelte'
  import Pathway from '$lib/Pathway.svelte'
  import type { PageProps } from './$types'
  let { data }: PageProps = $props()
  const date = new Intl.DateTimeFormat('th-TH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Bangkok',
  })
</script>

<svelte:head><title>MACRO LMS · เรียนรู้ผ่านการลงมือทำ</title></svelte:head>
<section class="welcome">
  <div class="welcome-copy">
    <h1>
      เปิดโลกการเรียนรู้<br />ไปกับ
      <span>
        MACRO<svg aria-hidden="true" viewBox="0 0 230 15">
          <path d="M3 12Q112 -4 227 9Q105 6 4 15Z" fill="#ff9245" />
        </svg>
      </span>
    </h1>
    <p>ค้นพบหลักสูตรที่สนใจ เรียนรู้ผ่านการลงมือทำ<br class="wide" />และนำความรู้ไปใช้ได้จริง</p>
    <form class="searchbox" action="/courses" role="search">
      <Search size={23} /><input
        aria-label="ค้นหาหลักสูตร"
        name="q"
        placeholder="ค้นหาหลักสูตร วิชา หรือผู้สอน"
        type="search"
        maxlength="100"
      />
      <button>ค้นหา</button>
    </form>
  </div>
  <img class="hero-art" src="/art/learn.svg" alt="" />
</section>
<section class="block-section">
  <div class="section-heading">
    <h2><Sparkles class="spark" size={29} />{data.featured.length ? 'หลักสูตรแนะนำ' : 'หลักสูตรล่าสุด'}</h2>
    <a href="/courses">ดูทั้งหมด <ArrowRight size={19} /></a>
  </div>
  {#if data.latest.length}
    <div class="course-grid">
      {#each data.featured.length ? data.featured : data.latest as course}<CourseCard {course} />{/each}
    </div>
  {:else}<div class="empty">
      <p>ยังไม่มีหลักสูตรที่เผยแพร่</p>
      <a href="/try">ทดลองเรียนเรื่องเศษส่วน →</a>
    </div>{/if}
</section>
<section class="block-section updates">
  <div>
    <div class="section-heading"><h2>หลักสูตรใหม่</h2></div>
    {#each data.latest as c}<a class="new-row" href={'/courses/' + c.id}>
        <img src={'/art/' + c.cover + '.svg'} alt="" />
        <div>
          <strong>{c.title}</strong>
          <p>{c.grade} · {date.format(new Date(c.publishedOn))}</p>
        </div>
        <ChevronRight size={19} />
      </a>
    {:else}<p>ติดตามหลักสูตรใหม่ได้ที่นี่</p>{/each}
  </div>
  <aside>
    <h2><Megaphone /> ข่าวสารและประกาศ</h2>
    <div>
      <a href="/try">ทดลองเรียนฟรี · แบ่งพิซซ่าให้เท่ากันทุกคน <ArrowRight size={17} /></a>
      <p>ลองเปลี่ยนจำนวนคนเพื่อดูว่าเศษส่วนเปลี่ยนไปอย่างไร โดยไม่ต้องเข้าสู่ระบบ</p>
    </div>
    <div>
      <a href="/portal">สำหรับนักเรียนที่มีบัญชีแล้ว <ArrowRight size={17} /></a>
      <p>เข้าเมนูห้องของฉันเพื่อดูรายวิชาที่ลงทะเบียนและกำหนดส่งงาน</p>
    </div>
  </aside>
</section>
<section class="block-section">
  <div class="section-heading">
    <h2>เรียนรู้ 5 ขั้นแบบ MACRO</h2>
    <a href="/about">รู้จัก MACRO <ArrowRight size={18} /></a>
  </div>
  <Pathway />
</section>
