<script lang="ts">
  import { Minus, Plus, Clock3, Users } from '@lucide/svelte'
  let people = $state(4),
    stage = $state(0)
  const steps = [
    ['M', 'ตั้งคำถาม', 'จะแบ่งพิซซ่าหนึ่งถาดให้เพื่อนทุกคนได้เท่ากันอย่างไร', '#f5dda2', 1],
    ['A', 'ลงมือทดลอง', 'ลองเพิ่มจำนวนคน แล้วสังเกตขนาดชิ้นพิซซ่าที่แต่ละคนได้รับ', '#c9e5fa', 4],
    ['C', 'สร้างชิ้นงาน', 'วาดแผนภาพแสดงเศษส่วนของพิซซ่าแต่ละชิ้น พร้อมอธิบายวิธีแบ่ง', '#cfead8', 3],
    ['R', 'แลกเปลี่ยน', 'เปรียบเทียบวิธีแบ่งกับเพื่อน แล้วบันทึกสิ่งที่ได้เรียนรู้', '#e6daf7', 2],
    ['O', 'ใช้จริง', 'ลองแบ่งอาหารที่บ้านอย่างเท่าเทียม แล้วบันทึกผล', '#ffd9c4', 2],
  ] as const
  let a = $derived(Math.PI / people)
</script>

<p class="mb-5 font-semibold">คณิตศาสตร์ ม.1　/　หน่วยที่ 3 · เศษส่วน</p>
<section class="grid items-center sm:grid-cols-2 p-[5%] rounded-4xl bg-[#e2f2e8] gap-3">
  <div class="stack">
    <span class="inline-block bg-white rounded-full px-4 py-1 text-sm font-semibold">
      กิจกรรมทดลอง · เศษส่วน
    </span>
    <h1 class="text-[clamp(2rem,5vw,4rem)]">แบ่งพิซซ่า<br />ให้เท่ากันทุกคน</h1>
    <div class="row"><Users />จำนวนคน</div>
    <div class="row">
      <button aria-label="ลดจำนวนคน" disabled={people === 2} onclick={() => people--}><Minus /></button>
      <strong class="text-2xl px-3">{people}</strong>
      <button aria-label="เพิ่มจำนวนคน" disabled={people === 8} onclick={() => people++}><Plus /></button>
    </div>
    <output class="block text-lg">แต่ละคนได้ <b class="text-3xl mx-1">1/{people}</b> ถาด</output>
  </div>
  <svg
    role="img"
    aria-label={'พิซซ่าแบ่งเป็น ' + people + ' ส่วนเท่ากัน'}
    viewBox="-205 -205 410 420"
    class="max-h-96 w-full"
  >
    <circle cy="9" r="191" fill="#c1dccf" /><circle r="191" fill="white" /><circle
      r="172"
      fill="#f6f3e9"
    />
    {#each Array(people) as _, i}
      <g transform={'rotate(' + ((i * 360) / people - 36) + ') translate(' + (i === 0 ? 21 : 0) + ' 0)'}>
        {#each [[153, '#b55e26'], [148, '#ec9940'], [133, '#d45230'], [126, '#ffcf63']] as [r, color]}
          <path
            d={'M0 0 L' +
              Number(r) * Math.cos(a) +
              ' ' +
              -Number(r) * Math.sin(a) +
              ' A' +
              r +
              ' ' +
              r +
              ' 0 0 1 ' +
              Number(r) * Math.cos(a) +
              ' ' +
              Number(r) * Math.sin(a) +
              'Z'}
            fill={String(color)}
            stroke="#fff8e8"
            stroke-width="2"
          />
        {/each}
        {#each Array(Math.ceil(12 / people)) as _, j}
          <g
            transform={'rotate(' +
              (((j + 0.5) * 360) / people / Math.ceil(12 / people) - 180 / people) +
              ')'}
          >
            <circle cx={j % 2 ? 80 : 97} r="16" fill="#be3c27" /><circle
              cx={j % 2 ? 78 : 95}
              cy="-2"
              r="13"
              fill="#ea5a37"
            />
            <circle cx={j % 2 ? 110 : 61} r="7" stroke="#433636" stroke-width="5" fill="none" />
            <ellipse cx="109" cy="-17" rx="12" ry="6" fill="#43834c" transform="rotate(-32 109 -17)" />
          </g>{/each}
      </g>{/each}
  </svg>
</section>
<div class="row justify-between mt-8 mb-4">
  <h2>เส้นทางการเรียนรู้</h2>
  <span class="row"><Clock3 size={18} />12 ชั่วโมง</span>
</div>
<div class="grid grid-cols-5 gap-2">
  {#each steps as s, i}<button
      style:background={s[3]}
      class={['text-[#153f3d]! flex-wrap px-1! border-2', stage !== i && 'border-transparent']}
      aria-pressed={stage === i}
      onclick={() => (stage = i)}
    >
      <b class="text-xl">{s[0]}</b><span class="sr-only md:not-sr-only">{s[1]}</span>
    </button>{/each}
</div>
<section class="card mt-4" aria-live="polite">
  <h3>{steps[stage][1]} · {steps[stage][4]} ชั่วโมง</h3>
  <p>{steps[stage][2]}</p>
</section>
