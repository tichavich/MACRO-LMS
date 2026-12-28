<script lang="ts">
  import { onMount } from 'svelte'
  import { fractions, phases, validate, type Design } from '$lib/design'
  import { api, message } from '$lib/api'
  let d = $state(fractions()),
    page = $state(0),
    info = $state(''),
    version = $state(''),
    saved = $state(''),
    due = $state(''),
    classId = $state('')
  let rooms = $state<{ id: string; class_code: string }[]>([]),
    versions = $state<{ id: string; design: Design }[]>([])
  let report = $derived(validate(d))
  async function run(fn: () => Promise<void>) {
    info = ''
    try {
      await fn()
    } catch (e) {
      info = message(e)
    }
  }
  onMount(() => {
    void run(async () => {
      rooms = (await api('home')).rooms
      classId = rooms[0]?.id ?? ''
      versions = await api('versions')
    })
  })
  function load(id: string) {
    version = id
    d = JSON.parse(JSON.stringify(versions.find((v) => v.id === id)?.design ?? fractions()))
    saved = id ? JSON.stringify(d) : ''
    info = ''
  }
  async function save() {
    const result = await api('design', { design: d, version })
    versions = await api('versions')
    load(result.id)
    info = 'บันทึกรุ่น ' + version + ' แล้ว'
  }
</script>

<div class="stack">
  <h1>ออกแบบหน่วย</h1>
  <label>
    ต้นแบบ<select value={version} onchange={(e) => load(e.currentTarget.value)}>
      <option value="">สร้างจากหน่วยเศษส่วน</option>
      {#each versions as v}<option value={v.id}>{v.design.title} · รุ่น {v.id}</option>{/each}
    </select>
  </label>
  <div class="row">
    {#each ['ข้อมูลและสื่อ', 'กระดานกิจกรรม', 'เกณฑ์ประเมิน', 'เปิดสอน'] as title, i}<button
        class={i === page ? '' : 'soft'}
        aria-pressed={i === page}
        onclick={() => (page = i)}
      >
        {i + 1}
        {title}
      </button>{/each}
  </div>
  <section class="card stack">
    {#if page === 0}
      <label>ชื่อหน่วย<input bind:value={d.title} /></label>
      <label>โจทย์ตั้งต้น<input bind:value={d.prompt} /></label>
      <label>บทอ่าน<textarea bind:value={d.reading}></textarea></label>
      <label>กิจกรรมทดแทน<textarea bind:value={d.alternative}></textarea></label>
      <label>สิทธิ์การใช้สื่อ<input bind:value={d.rights} /></label>
      <label><input type="checkbox" bind:checked={d.group} /> สร้างชิ้นงานกลุ่ม</label>
      <label><input type="checkbox" bind:checked={d.quiz} /> เพิ่มแบบทดสอบท้าย A</label>
    {:else if page === 1}
      <label>จำนวนงานเลือกขั้นต่ำ<input type="number" min="1" max="2" bind:value={d.quota} /></label>
      {#each d.activities as a, i}
        <div class="grid gap-2 md:grid-cols-[1fr_8rem_8rem]">
          <label>
            F{i + 1} · {phases[i]} · {i === 7 || i === 8 ? 'งานเลือก' : 'บังคับ'}<input
              bind:value={a.title}
            />
          </label>
          <label>นาที<input type="number" bind:value={a.minutes} /></label>
          <label>หลังลำดับที่<input type="number" bind:value={a.after} /></label>
        </div>{/each}
    {:else if page === 2}
      <h2>น้ำหนักพัฒนาการ</h2>
      <div class="grid grid-cols-3 gap-3 md:grid-cols-5">
        {#each d.weights as _, i}<label>
            {'MACRO'[i]} %<input type="number" bind:value={d.weights[i]} />
          </label>{/each}
      </div>
      <h2>เกณฑ์ O1</h2>
      {#each d.indicators as item, i}
        <div class="grid md:grid-cols-3 gap-3">
          <label>I{i + 1}<input bind:value={item.name} /></label>
          <label>เกณฑ์<input bind:value={item.criterion} /></label>
          <label>น้ำหนัก %<input type="number" bind:value={item.weight} /></label>
        </div>
        <label>
          <input
            type="checkbox"
            checked={d.activities[13].covers.includes(i + 1)}
            onchange={(e) => {
              const a = d.activities[13]
              a.covers = e.currentTarget.checked
                ? [...a.covers, i + 1]
                : a.covers.filter((n) => n !== i + 1)
            }}
          />
          ประเมิน I{i + 1} ใน O1
        </label>
      {/each}
    {:else}
      <h2>{d.title} · 15 กิจกรรม</h2>
      <label>
        ห้องเรียน<select bind:value={classId}>
          {#each rooms as r}<option value={r.id}>{r.class_code}</option>{/each}
        </select>
      </label>
      <label>กำหนดส่ง<input type="date" bind:value={due} /></label>
      {#if saved !== JSON.stringify(d)}<p>บันทึกรุ่นก่อนเปิดสอน</p>{:else}
        <button
          disabled={!classId || !due || !!report.errors.length}
          onclick={() =>
            run(async () => {
              const res = await api('open', { classId, due, version })
              info = 'เปิดสอนสำเร็จ รหัส ' + res.id
            })}
        >
          เปิดสอนห้องนี้
        </button>{/if}
    {/if}
  </section>
  <p role="alert">{report.errors.join(' · ')}</p>
  <p>{report.warnings.join(' · ')}</p>
  <div class="row">
    <button class="soft" onclick={() => run(save)}>บันทึกรุ่นใหม่</button>{#if page < 3}<button
        onclick={() => page++}
      >
        ถัดไป
      </button>{/if}<a href="/portal">กลับห้องของฉัน</a>
  </div>
  <p role="status">{info}</p>
</div>
