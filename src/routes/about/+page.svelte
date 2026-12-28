<script lang="ts">
  import Pathway from '$lib/Pathway.svelte'
  import { ArrowRight } from '@lucide/svelte'
</script>

<svelte:head><title>เกี่ยวกับ MACRO · MACRO LMS</title></svelte:head>
<div class="crumb"><a href="/">หน้าแรก</a> / เกี่ยวกับ MACRO</div>
<section class="welcome about">
  <div class="welcome-copy">
    <h1>รู้จัก <span>MACRO LMS</span></h1>
    <p>
      ห้องเรียนออนไลน์ที่เริ่มต้นจากคำถามของผู้เรียน ครูออกแบบกิจกรรมและให้คำแนะนำตลอดทาง ตั้งแต่การสำรวจความคิด
      ไปจนถึงการสร้างผลงานและลองใช้จริง
    </p>
    <a class="btn" href="/courses">สำรวจหลักสูตร <ArrowRight size={18} /></a>
  </div>
  <img class="hero-art" src="/art/learn.svg" alt="" />
</section>
<section class="block-section">
  <div class="section-heading">
    <h2>5 ขั้นตอนการเรียนรู้</h2>
    <a href="/try">ทดลองเรียน <ArrowRight size={18} /></a>
  </div>
  <Pathway />
</section>
