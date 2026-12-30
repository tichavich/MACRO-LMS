<script lang="ts">
  import type { Student } from './lesson'
  import type { Design } from './design'
  import Task from './Task.svelte'
  let {
    p,
    teacher,
    design,
    act,
  }: {
    p: Student
    teacher: boolean
    design: Design
    act: (name: string, d: object) => Promise<unknown>
  } = $props()
  const parts = ['O1', 'O2']
  let stages = $state<number[]>([]),
    rubric = $state<number[]>([]),
    impact = $state<number>(),
    peer = $state(false),
    reason = $state(''),
    status = $state<Record<string, string>>({})
  let last = $derived(parts.map((part) => p.evidence?.findLast((x) => x.part === part)))
</script>

<section id="stage-O" class="card stack">
  <h2 tabindex="-1">O · นำไปใช้จริง</h2>
  <p>ผลงานรุ่น {p.reflection?.version} · ส่งส่วนตัวถึงครู</p>
  {#each parts as part, i}
    <div id={part} class="stack">
      <h3>{part} · {i ? 'บันทึกผลการใช้จริง' : 'หลักฐานตามตัวชี้วัด'}</h3>
      {#if design.content}<p>{design.activities[13 + i].title}</p>{/if}
      {#each p.evidence?.filter((x) => x.part === part) ?? [] as log}
        <div class="soft p-4 rounded-xl">
          {#if log.plan}<p>{log.context} · {log.target} · {log.plan}</p>{/if}
          <p>{log.text}</p>
          <strong>
            {log.status === 'WAITING' ? 'รอตรวจ' : log.status === 'PASSED' ? 'ผ่านแล้ว' : 'ส่งคืน'} · {log.note ??
              ''}
          </strong>
        </div>
      {/each}
      {#if teacher && last[i]?.status === 'WAITING'}
        <label>
          ผลตรวจ {part}<select bind:value={status[part]}>
            <option value="PASSED">ผ่าน</option><option value="RETURNED">ส่งคืน</option>
          </select>
        </label>
        <Task
          label={'บันทึกผล ' + part}
          fields={{ note: 'เหตุผลและข้อเสนอแนะ' }}
          submit={(d) => act('assess', { ...d, part, status: status[part] ?? 'PASSED' })}
        />
      {:else if !teacher && (!last[i] || last[i]?.status === 'RETURNED')}
        <Task
          label={'ส่ง ' + part}
          fields={i
            ? { context: 'บริบท', target: 'ผู้ได้รับประโยชน์', plan: 'แผนและจุดประสงค์', text: 'ผลที่เกิดขึ้นจริง' }
            : { text: 'อธิบายวิธีทำและเหตุผล' }}
          submit={(d) => act('evidence', { part, ...d })}
        />
      {/if}
    </div>{/each}
  {#if p.result}
    <h3 id="results" tabindex="-1">ครูรับรองแล้ว · รุ่น {p.result.version}</h3>
    <p>พัฒนาการใน LMS · {p.result.development}/100</p>
    <p>{p.result.peerReason}</p>
    <p>ผลที่ส่งทะเบียน · O {p.result.o}/100 (O1 {p.result.o1} · O2 {p.result.o2})</p>
  {/if}
  {#if teacher && last.every((e) => e?.status === 'PASSED')}
    <form
      class="stack"
      onsubmit={(e) => {
        e.preventDefault()
        void act('grade', { stages, rubric, impact, peer, reason, previous: p.result?.version ?? 0 })
      }}
    >
      <h3>ประเมินรายบุคคล · เต็ม 100 ต่อช่อง</h3>
      <div class="grid grid-cols-2 md:grid-cols-4 gap-3">
        {#each ['M', 'A', 'C', 'R'] as phase, i}<label>
            {phase}<input type="number" step=".01" min="0" max="100" required bind:value={stages[i]} />
          </label>{/each}
      </div>
      <label><input type="checkbox" bind:checked={peer} /> ใช้คะแนนเพื่อนร่วมประเมิน C เมื่อครบ 2 คน</label>
      {#each design.indicators as item, i}<label>
          O1 · {item.criterion} ({item.weight}%)<input
            type="number"
            step=".01"
            min="0"
            max="100"
            required
            bind:value={rubric[i]}
          />
        </label>{/each}
      <label>
        O2 · ผลนำไปใช้<input type="number" step=".01" min="0" max="100" required bind:value={impact} />
      </label>
      {#if p.result}<label>เหตุผลแก้ไข<input required bind:value={reason} /></label>{/if}
      <button>{p.result ? 'รับรองรุ่นแก้ไข' : 'รับรองผล'}</button>
    </form>
  {/if}
</section>
