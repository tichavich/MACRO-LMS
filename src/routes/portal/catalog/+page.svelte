<script lang="ts">
  import type { PageProps } from './$types'
  import { api, message } from '$lib/api'
  import { emptyListing, covers, coverLabels, type Managed } from '$lib/catalog'
  import { invalidateAll } from '$app/navigation'
  let { data }: PageProps = $props()
  let current = $state<Managed>(),
    d = $state(emptyListing()),
    goals = $state(''),
    units = $state(''),
    info = $state(''),
    busy = $state(false),
    confirmed = $state(false)
  const lines = (s: string) =>
    s
      .split('\n')
      .map((x) => x.trim())
      .filter(Boolean)
  const draft = $derived({ ...d, goals: lines(goals), units: lines(units) })
  const saved = $derived(current && JSON.stringify(draft) === JSON.stringify(current.draft))
  function select(item?: Managed) {
    current = item
    d = item ? structuredClone($state.snapshot(item.draft)) : emptyListing()
    goals = d.goals.join('\n')
    units = d.units.join('\n')
    confirmed = false
    info = ''
  }
  async function update(action: string) {
    busy = true
    info = ''
    try {
      const { id } = await api('catalog', {
        action,
        id: current?.id,
        revision: current?.revision,
        draft,
        confirmed,
      })
      await invalidateAll()
      select(data.entries.find((x) => x.id === id))
      info =
        action === 'publish' ? 'เผยแพร่แล้ว' : action === 'unpublish' ? 'ถอนการเผยแพร่แล้ว' : 'บันทึกร่างแล้ว'
    } catch (e) {
      info = message(e)
    } finally {
      busy = false
    }
  }
</script>

<div class="stack">
  <a href="/portal">← กลับห้องของฉัน</a>
  <h1>จัดการหลักสูตรสาธารณะ</h1>
  <p>ใส่เฉพาะข้อมูลที่อนุญาตให้บุคคลทั่วไปอ่านได้ ห้ามใส่รายชื่อ ข้อมูลติดต่อ หรือผลงานของนักเรียน</p>
  <label>
    เลือกหลักสูตร<select
      disabled={busy}
      value={current?.id ?? ''}
      onchange={(e) => select(data.entries.find((x) => x.id === e.currentTarget.value))}
    >
      <option value="">สร้างหลักสูตรใหม่</option>
      {#each data.entries as item}<option value={item.id}>
          {item.draft.title} · {item.online ? 'เผยแพร่แล้ว' : 'ฉบับร่าง'}
        </option>{/each}
    </select>
  </label>
  <form
    class="card stack"
    onsubmit={(e) => {
      e.preventDefault()
      void update(current ? 'save' : 'create')
    }}
    oninput={() => (confirmed = false)}
  >
    <fieldset class="stack" disabled={busy}>
      <label>ชื่อหลักสูตร<input required maxlength="100" bind:value={d.title} /></label>
      <div class="grid gap-4 sm:grid-cols-2">
        <label>ระดับชั้น<input required maxlength="30" placeholder="ม.1" bind:value={d.grade} /></label>
        <label>กลุ่มสาระ<input required maxlength="60" bind:value={d.subject} /></label>
        <label>ชื่อผู้สอนที่ใช้แสดง<input required maxlength="80" bind:value={d.instructor} /></label>
        <label>จำนวนชั่วโมง<input type="number" required min="1" max="999" bind:value={d.hours} /></label>
        <label>
          ภาพปก<select bind:value={d.cover}>
            {#each covers as cover, i}<option value={cover}>{coverLabels[i]}</option>{/each}
          </select>
        </label>
        <img src={'/art/' + d.cover + '.svg'} alt="ตัวอย่างภาพปก" class="max-w-60 w-full rounded-xl" />
      </div>
      <label>คำอธิบาย<textarea required maxlength="650" bind:value={d.summary}></textarea></label>
      <label>จุดประสงค์ (หนึ่งข้อต่อบรรทัด สูงสุด 15 ข้อ)<textarea required bind:value={goals}></textarea></label>
      <label>
        หน่วยการเรียนรู้ (หนึ่งหน่วยต่อบรรทัด สูงสุด 50 หน่วย)<textarea required bind:value={units}></textarea>
      </label>
      <label>
        เกณฑ์การประเมิน<textarea required maxlength="600" bind:value={d.assessment}></textarea>
      </label>
      <label><input type="checkbox" bind:checked={d.featured} /> แสดงในหลักสูตรแนะนำ</label>
      <button>บันทึกร่าง</button>
    </fieldset>
  </form>
  <p role="status">{info}</p>
  {#if current}
    <section class="card stack">
      <h2>{current.online ? 'มีฉบับเผยแพร่อยู่' : 'ยังไม่เผยแพร่'}</h2>
      {#if saved}
        <label>
          <input type="checkbox" bind:checked={confirmed} /> ตรวจข้อมูลทุกช่องแล้วและอนุญาตให้เผยแพร่สู่สาธารณะ
        </label>
        <button disabled={busy || !confirmed} onclick={() => update('publish')}>ยืนยันเผยแพร่</button>
      {:else}<p>กรุณาบันทึกร่างก่อนเผยแพร่</p>{/if}
      {#if current.online}<div class="row">
          <a href={'/courses/' + current.id} data-sveltekit-reload>ดูฉบับสาธารณะ ↗</a>
          <button
            class="soft"
            disabled={busy}
            onclick={() => {
              if (confirm('ถอนการเผยแพร่หลักสูตรนี้หรือไม่')) void update('unpublish')
            }}
          >
            ถอนการเผยแพร่
          </button>
        </div>{/if}
    </section>
  {/if}
</div>
