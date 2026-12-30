<script lang="ts">
  import Decisions from './Decisions.svelte'
  import { Button } from '$lib/components/ui/button'
  import { Textarea } from '$lib/components/ui/textarea'
  import { Input } from '$lib/components/ui/input'
  import { Badge } from '$lib/components/ui/badge'
  import { onMount } from 'svelte'
  import type { Answer, Exam } from '$lib/exam'
  let {
    exam,
    teacher,
    id,
    act,
    refresh,
  }: {
    exam: Exam
    teacher: boolean
    id: string
    act: (action: string, data: object) => Promise<unknown>
    refresh: () => Promise<void>
  } = $props()
  let drafts = $state<Record<number, { value: Answer; base: Answer }>>({})
  let marks = $state<Record<number, { points?: number; feedback: string }>>({})
  let busy = $state(false),
    info = $state('')
  let clock = $state(0)
  let offset = 0
  $effect(() => {
    offset = exam.now - performance.now()
    clock = exam.now
  })
  let left = $derived(Math.max(0, Math.ceil(((exam.end ?? 0) - clock) / 1000)))
  let active = $derived(exam.status === 'active')
  let dirty = $derived(Object.keys(drafts).length)
  let saved = $derived(exam.answers?.filter((a) => a !== null).length ?? 0)
  onMount(() => {
    const timer = setInterval(() => {
      clock = performance.now() + offset
      if (active && !left && navigator.onLine) void refresh()
    }, 1000)
    return () => clearInterval(timer)
  })
  function edit(i: number, value: Answer) {
    drafts[i] = { base: drafts[i] ? drafts[i].base : exam.answers![i], value }
    info = ''
  }
  async function submit(action: string, data: object = {}, i?: number) {
    if (busy) return false
    busy = true
    info = ''
    try {
      const ok = await act(action, {
        revision: exam.revision,
        ...(teacher ? { student: id } : {}),
        ...data,
      })
      if (!ok) {
        info = 'ยังยืนยันการบันทึกไม่ได้ ตรวจข้อมูลล่าสุดแล้วลองอีกครั้ง'
        await refresh()
      } else if (i !== undefined) {
        delete drafts[i]
        info = 'บันทึกข้อ ' + (i + 1) + ' แล้ว'
      }
      return !!ok
    } finally {
      busy = false
    }
  }
  function display(i: number, a: Answer) {
    if (a === null) return 'ไม่ได้ตอบ'
    if (typeof a === 'boolean') return a ? 'ถูก' : 'ผิด'
    return typeof a === 'number' ? exam.questions![i].options![a] : a
  }
  let short = $derived(exam.questions?.flatMap((q, i) => (q.kind === 'short' ? [i] : [])) ?? [])
  let pending = $derived(teacher && exam.status === 'pending')
  const labels = {
    ready: 'พร้อมสอบ',
    active: 'กำลังสอบ',
    pending: 'ส่งแล้ว · รอตรวจ',
    graded: 'ตรวจเสร็จ · รอครูเปิดผล',
    released: 'ตรวจเสร็จ · เปิดผลแล้ว',
  }
</script>

<section class="card min-w-0 space-y-4" id="quiz" tabindex="-1" aria-label="แบบทดสอบท้าย A2">
  <div class="flex flex-wrap items-center justify-between gap-2">
    <h2>แบบทดสอบท้าย A2{exam.round ? ' · รอบ ' + exam.round : ''}</h2>
    <Badge aria-hidden="true" variant="secondary">{labels[exam.status]}</Badge>
  </div>
  <p>{exam.count} ข้อ · {exam.maximum} คะแนน · {exam.minutes} นาที</p>
  <p role="status">
    {(active && left && info) ||
      ((active && !left) || exam.expired
        ? 'หมดเวลาแล้ว ใช้เฉพาะคำตอบที่บันทึกทันเวลา · ' + labels[exam.status]
        : labels[exam.status])}
  </p>
  {#if exam.status === 'ready'}
    <p>สอบได้หนึ่งครั้ง หากมีเหตุขัดข้องครูอาจอนุมัติให้สอบซ่อม บันทึกทีละข้อ เวลาจะเดินต่อเมื่อปิดหน้าหรือขาดการเชื่อมต่อ</p>
    <Button disabled={busy} onclick={() => submit('start')}>เริ่มสอบ {exam.minutes} นาที</Button>
  {:else}
    {#if active}
      <p role="timer" class="font-semibold tabular-nums text-primary">
        เหลือ {Math.floor(left / 60)} นาที {left % 60} วินาที
      </p>
      {#if !teacher}<p>บันทึกแล้ว {saved} จาก {exam.count} ข้อ{dirty ? ' · มีคำตอบที่ยังไม่บันทึก' : ''}</p>{/if}
    {:else if exam.total !== undefined}
      <p class="text-lg font-semibold text-primary">ได้ {exam.total} / {exam.maximum} คะแนน</p>
    {/if}
    {#each exam.questions ?? [] as q, i}
      {const original = $derived(exam.answers![i])}
      {const value = $derived(drafts[i]?.value ?? original)}
      {const conflict = $derived(drafts[i] && drafts[i].base !== original && original !== value)}
      <fieldset disabled={busy || (active && !left)} class="min-w-0 space-y-3 rounded-xl border p-3">
        <legend class="max-w-full px-1 font-semibold">{i + 1}. {q.prompt} ({q.points} คะแนน)</legend>
        {#if active}
          {#if q.kind === 'short'}
            <Textarea
              maxlength={3000}
              aria-label={'คำตอบข้อ ' + (i + 1)}
              value={String(value ?? '')}
              oninput={(e) => edit(i, e.currentTarget.value)}
            />
          {:else}
            {#each q.options ?? ['ถูก', 'ผิด'] as option, j}
              {const choice = $derived(q.kind === 'boolean' ? j === 0 : j)}
              <label
                data-slot="option"
                class="flex cursor-pointer items-center gap-3 rounded-lg border p-3 has-checked:border-primary has-checked:bg-secondary"
              >
                <input
                  data-slot="choice"
                  type="radio"
                  class="size-5 shrink-0 accent-primary"
                  name={'answer-' + i}
                  checked={value === choice}
                  onchange={() => edit(i, choice)}
                />{option}
              </label>
            {/each}
          {/if}
          {#if conflict}
            <p role="alert">คำตอบในหน้าต่างอื่นเปลี่ยนเป็น {display(i, original)}</p>
            <Button variant="outline" onclick={() => delete drafts[i]}>ใช้คำตอบที่บันทึกไว้</Button>
            <Button onclick={() => (drafts[i].base = original)}>แก้จากคำตอบของฉัน</Button>
          {:else}
            <Button
              variant="outline"
              disabled={!drafts[i] || !String(value).trim()}
              onclick={() => submit('answer', { index: i, answer: value }, i)}
            >
              บันทึกข้อ {i + 1}
            </Button>
            {#if original !== null && !drafts[i]}<span class="ml-2 text-sm">บันทึกแล้ว</span>{/if}
          {/if}
        {:else}
          <p class="whitespace-pre-wrap">คำตอบ · {display(i, original)}</p>
          {#if exam.keys && q.kind !== 'short'}<p>เฉลย · {display(i, exam.keys[i])}</p>{/if}
          {#if exam.rubrics?.[i]}<p>แนวตรวจ · {exam.rubrics[i]}</p>{/if}
          {#if exam.marks?.[i]}<p>ได้ {exam.marks[i]?.points} คะแนน</p>
            {#if exam.marks[i]?.feedback}<p>ข้อเสนอแนะ · {exam.marks[i]?.feedback}</p>{/if}
          {:else if pending && q.kind === 'short'}
            <label>
              คะแนนข้อ {i + 1}<Input
                type="number"
                min="0"
                max={q.points}
                value={marks[i]?.points}
                oninput={(e) =>
                  (marks[i] = {
                    feedback: marks[i]?.feedback ?? '',
                    points: e.currentTarget.valueAsNumber,
                  })}
              />
            </label>
            <label>
              ข้อเสนอแนะข้อ {i + 1}<Textarea
                maxlength={2000}
                value={marks[i]?.feedback ?? ''}
                oninput={(e) => (marks[i] = { ...marks[i], feedback: e.currentTarget.value })}
              />
            </label>
          {/if}
        {/if}
      </fieldset>
    {/each}
    {#if active && !teacher}
      {#if saved < exam.count}<p>ยังไม่ได้ตอบ {exam.count - saved} ข้อ ส่งแล้วจะแก้ไขไม่ได้</p>{/if}
      <Button disabled={busy || !left || !!dirty} onclick={() => submit('finish')}>ส่งข้อสอบ</Button>
    {:else if pending}
      <Button
        disabled={busy ||
          short.some(
            (i) =>
              !marks[i]?.feedback.trim() ||
              !Number.isInteger(marks[i]?.points) ||
              marks[i].points! < 0 ||
              marks[i].points! > exam.questions![i].points,
          )}
        onclick={() => submit('markQuiz', { marks: short.map((i) => marks[i]) })}
      >
        ยืนยันผลตรวจ
      </Button>
    {:else if teacher && exam.status === 'graded'}
      <Button disabled={busy} onclick={() => submit('releaseQuiz')}>เปิดผลให้ผู้เรียน</Button>
    {/if}
  {/if}
  {#if exam.round}<Decisions {teacher} {exam} {submit} {busy} />{/if}
</section>
