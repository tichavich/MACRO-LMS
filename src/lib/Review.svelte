<script lang="ts">
  import Task from './Task.svelte'
  import { prompts, type ReviewView, type Student } from './lesson'
  let {
    p,
    review,
    teacher,
    act,
  }: {
    p: Student
    review: ReviewView
    teacher: boolean
    act: (action: string, d?: object) => Promise<unknown>
  } = $props()
  let checked = $state(false),
    revision = $state(''),
    level = $state<Record<string, number>>({})
</script>

<section class="card stack">
  <h2>R · แลกเปลี่ยนและสะท้อนคิด</h2>
  {#if p.presentation}
    <p>หลักฐานการนำเสนอ · {p.presentation}</p>
    {#if teacher && !p.reflection}
      {#if !review.approved}
        <label><input type="checkbox" bind:checked /> ตรวจและลบชื่อ รหัส และข้อมูลระบุตัวแล้ว</label>
        <Task
          label="อนุมัติสำเนา"
          fields={{ text: 'ข้อความสำหรับเพื่อน ไม่มีชื่อหรือลิงก์' }}
          submit={(d) => act('approve', { ...d, checked })}
        />
      {/if}
      <button onclick={() => act('assign')}>สุ่มงานทั้งห้อง</button>
      <Task
        label="รับรองงานทดแทน"
        fields={{ text: 'หลักฐานกรณีรีวิวไม่ครบ' }}
        submit={(d) => act('substitute', d)}
      />
    {/if}
    {#each review.tasks as task, i (task.key)}
      <section class="soft card stack">
        <h3>งานที่ {i + 1} {teacher ? '· รุ่น ' + task.version : ''}</h3>
        <p>{task.text}</p>
        {#if task.feedback}<p>รีวิวแล้ว · {task.feedback.advice}</p>
        {:else if !teacher && !p.reflection}
          <label>
            ระดับตามเกณฑ์<select bind:value={level[task.key]}>
              {#each [1, 2, 3, 4] as n}<option value={n}>{n}</option>{/each}
            </select>
          </label>
          <Task
            label="ส่งรีวิว"
            fields={{ first: 'คำชมข้อ 1', second: 'คำชมข้อ 2', advice: 'ข้อเสนอแนะอย่างน้อย 20 ตัวอักษร' }}
            submit={(d) => act('feedback', { ...d, key: task.key, level: level[task.key] ?? 1 })}
          />
        {/if}
      </section>
    {/each}
    {#each review.received as f}<p>เพื่อนแนะนำ · {f.first} · {f.second} · {f.advice}</p>{/each}
    {#if p.substitute}<p>ครูรับรองงานทดแทนแล้ว</p>{/if}
    {#if p.reflection}<p>อ้างอิงรุ่น {p.reflection.version} · {p.reflection.reason}</p>
      {#each p.reflection.answers as answer, i}<p>{prompts[i]} · {answer}</p>{/each}
    {:else if !teacher}
      {#if p.substitute || review.tasks.filter((t) => t.feedback).length === 2}
        <label>ฉบับปรับปรุง (เว้นว่างเพื่อคงงานเดิม)<textarea bind:value={revision}></textarea></label>
        <Task
          label="บันทึกสะท้อนคิด"
          fields={{
            a0: prompts[0],
            a1: prompts[1],
            a2: prompts[2],
            a3: prompts[3],
            reason: 'เหตุผลที่ปรับหรือคงงาน',
          }}
          submit={(d) => act('reflect', { ...d, revision })}
        />
      {:else}<p>รอรับงานและทบทวน 2 ชิ้น หรือให้ครูรับรองงานทดแทน</p>{/if}
    {/if}
  {:else if !teacher}
    <Task
      label="ยืนยันการนำเสนอ"
      fields={{ text: 'บันทึกหลักฐานการนำเสนอ' }}
      submit={(d) => act('present', d)}
    />
  {/if}
</section>
