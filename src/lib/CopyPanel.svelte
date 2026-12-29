<script lang="ts">
  import { tick } from 'svelte'
  import { message } from './api'
  let input = $state<HTMLTextAreaElement>(),
    issue = $state('')
  const uid = $props.id()
  import Task from './Task.svelte'
  import type { ReviewView } from './lesson'
  let {
    teacher,
    review,
    version,
    act,
  }: {
    teacher: boolean
    review: ReviewView
    version: string
    act: (action: string, d: object) => Promise<unknown>
  } = $props()
  let checked = $state(false),
    busy = $state(false)
  let copy = $derived(review.copy)
  let text = $state('')
  let ref = $derived({ version, revision: copy?.revision ?? 0 })
  async function send() {
    if (busy) return
    busy = true
    try {
      await act(teacher ? 'approve' : 'submitCopy', {
        ...ref,
        text: teacher ? copy?.text : text,
        checked,
      })
    } catch (e) {
      issue = message(e)
      await tick()
      input?.focus()
    } finally {
      busy = false
    }
  }
</script>

<section class="soft card stack">
  <h3>สำเนาสำหรับเพื่อน {copy ? '· ฉบับ ' + copy.revision : ''}</h3>
  {#if review.distributed}
    <p>แจกสำเนาแล้ว · ปิดการแก้ไข</p>
  {:else}
    {#if copy}
      <p class="whitespace-pre-wrap break-words">{copy.text}</p>
      <p role="status">
        {copy.status === 'APPROVED'
          ? 'ครูอนุมัติแล้ว'
          : copy.status === 'RETURNED'
            ? 'ส่งคืนเพื่อแก้ไข'
            : 'รอครูตรวจ'}
      </p>
      {#if copy.note}<p>คำแนะนำจากครู · {copy.note}</p>{/if}
    {/if}
    {#if !teacher || copy?.status === 'PENDING'}
      <p>ใช้เฉพาะเนื้อหางาน ตัดชื่อ ชื่อเล่น รหัส ข้อมูลติดต่อ และรายละเอียดที่เพื่อนอาจจำได้</p>
      {#if !teacher}
        <label>
          ข้อความที่จะให้เพื่อนเห็น<textarea
            bind:this={input}
            aria-invalid={issue ? true : undefined}
            aria-describedby={issue ? uid : undefined}
            bind:value={text}
            maxlength="3000"
            oninput={() => {
              checked = false
              issue = ''
            }}></textarea>
        </label>
        {#if issue}<p id={uid} role="alert">{issue}</p>{/if}
        {#if text}<p class="whitespace-pre-wrap break-words">ตัวอย่างสำหรับเพื่อน · {text}</p>{/if}
        {#if review.approved}<p>การส่งใหม่จะยกเลิกการอนุมัติเดิม</p>{/if}
      {/if}
      <label><input type="checkbox" bind:checked /> ตรวจแล้วว่าไม่มีข้อมูลระบุตัวตน</label>
      <button disabled={busy || !checked || (!teacher && !text.trim())} onclick={send}>
        {teacher ? 'อนุมัติสำเนา' : 'ส่งสำเนาให้ครูตรวจ'}
      </button>
    {:else if !copy}<p>รอผู้เรียนตรวจและส่งสำเนา</p>{/if}
    {#if teacher && copy && copy.status !== 'RETURNED'}
      <Task
        label="ส่งคืนสำเนา"
        fields={{ note: 'คำแนะนำให้เจ้าของงานแก้ไข' }}
        submit={(d) => act('returnCopy', { ...ref, ...d })}
      />
    {/if}
  {/if}
</section>
