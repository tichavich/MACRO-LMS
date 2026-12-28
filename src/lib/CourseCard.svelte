<script lang="ts">
  import type { Course } from './catalog'
  import { Clock3, BookOpen, ArrowUpRight, UserRound } from '@lucide/svelte'
  let { course: c }: { course: Course } = $props()
</script>

<a class="course-card" href={'/courses/' + c.id}>
  <div class="cover"><img src={'/art/' + c.cover + '.svg'} alt="" /><span>{c.grade}</span></div>
  <div class="card-copy">
    <div class="subject">{c.subject}</div>
    <h3>{c.title}</h3>
    <div class="byline"><UserRound size={16} />{c.instructor}</div>
    <div class="stats">
      <span><Clock3 size={16} />{c.hours} ชั่วโมง</span><span>
        <BookOpen size={17} />{c.units.length} หน่วย
      </span><ArrowUpRight size={20} />
    </div>
  </div>
</a>
