<script lang="ts">
  import { Button } from '$lib/components/ui/button'
  import { Textarea } from '$lib/components/ui/textarea'
  import type { Exam, DecisionKind } from '$lib/exam'
  let {
    exam,
    teacher,
    busy,
    submit,
  }: {
    exam: Exam
    teacher: boolean
    busy: boolean
    submit: (action: string, data: object) => Promise<boolean>
  } = $props()
  let reason = $state('')
  const labels: Record<DecisionKind, string> = {
    incident: 'แจ้งเหตุขัดข้อง',
    grant: 'อนุมัติสอบซ่อม',
    resolve: 'ปิดเรื่อง',
    cancel: 'ถอนสิทธิ์สอบซ่อม',
    retake: 'เริ่มสอบซ่อม',
  }
  async function record(action: DecisionKind) {
    if (await submit(action, { reason })) reason = ''
  }
  let allowed = $derived(
    teacher
      ? exam.canDecide && (exam.incident || exam.status === 'released')
      : !exam.incident && !exam.canRetake,
  )
</script>

<div class="space-y-3 border-t pt-4">
  {#if exam.canRetake}
    <p role="status" class="font-semibold text-primary">อนุมัติให้สอบซ่อมได้ 1 ครั้ง</p>
    {#if !teacher}
      <p>เวลาจะเริ่มเมื่อกดปุ่ม ผลรอบเดิมเก็บในประวัติ การสอบซ่อมไม่เปลี่ยนคะแนน O</p>
      <Button disabled={busy} onclick={() => submit('retake', {})}>เริ่มสอบซ่อม {exam.minutes} นาที</Button>
    {/if}
  {:else if exam.incident}
    <p role="status">แจ้งเหตุแล้ว · รอครูพิจารณา</p>
  {/if}
  {#if allowed}
    <details class="space-y-3">
      <summary class="cursor-pointer font-semibold text-primary">
        {teacher ? 'จัดการเหตุและสิทธิ์สอบซ่อม' : 'แจ้งเหตุขัดข้อง'}
      </summary>
      <p class="text-sm">
        {teacher
          ? 'อนุมัติได้หลังเปิดผลรอบเดิม เหตุผลจะบันทึกในประวัติสำหรับครู'
          : 'การแจ้งเหตุไม่หยุดเวลา โปรดระบุปัญหาโดยไม่ใส่คำตอบหรือข้อมูลส่วนตัว'}
      </p>
      <label>
        {teacher ? 'เหตุผลของครู' : 'รายละเอียดปัญหา'}<Textarea
          maxlength={1000}
          rows={2}
          bind:value={reason}
        />
      </label>
      <div class="flex flex-wrap gap-2">
        {#if !teacher}
          <Button disabled={busy || !reason.trim()} onclick={() => record('incident')}>
            ส่งเรื่องให้ครู
          </Button>
        {:else if exam.canRetake}
          <Button disabled={busy || !reason.trim()} onclick={() => record('cancel')}>
            ถอนสิทธิ์สอบซ่อม
          </Button>
        {:else}
          {#if exam.status === 'released'}<Button
              disabled={busy || !reason.trim()}
              onclick={() => record('grant')}
            >
              อนุมัติสอบซ่อม
            </Button>{/if}
          {#if exam.incident}<Button
              variant="outline"
              disabled={busy || !reason.trim()}
              onclick={() => record('resolve')}
            >
              ปิดเรื่อง
            </Button>{/if}
        {/if}
      </div>
    </details>
  {/if}
  {#if exam.decisions?.length}
    <details>
      <summary class="cursor-pointer font-semibold text-primary">
        ประวัติการสอบและการแจ้งเหตุ ({exam.decisions.length})
      </summary>
      <ol class="mt-3 space-y-2">
        {#each exam.decisions as event}
          <li class="rounded-lg border p-3 text-sm">
            <p class="font-semibold">รอบ {event.round} · {labels[event.kind]} {event.actor ?? ''}</p>
            <p>{new Date(event.time).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok' })}</p>
            {#if event.reason}<p>{event.reason}</p>{/if}
            {#if event.previous}
              {const past = $derived(event.previous)}
              <details>
                <summary class="cursor-pointer font-semibold">
                  ผลรอบ {event.round} · {past.total} / {exam.maximum} คะแนน
                </summary>
                {#each past.questions as q, i}
                  {const a = $derived(past.answers[i])}
                  <p class="mt-2">{i + 1}. {q.prompt} · {past.marks[i].points} / {q.points}</p>
                  <p>
                    คำตอบ · {a === null
                      ? 'ไม่ได้ตอบ'
                      : typeof a === 'number'
                        ? q.options?.[a]
                        : typeof a === 'boolean'
                          ? a
                            ? 'ถูก'
                            : 'ผิด'
                          : a}
                  </p>
                  {#if past.marks[i].feedback}<p>{past.marks[i].feedback}</p>{/if}
                {/each}
              </details>
            {/if}
          </li>
        {/each}
      </ol>
    </details>
  {/if}
</div>
