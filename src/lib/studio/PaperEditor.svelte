<script lang="ts">
  import { Button } from '$lib/components/ui/button'
  import { Input } from '$lib/components/ui/input'
  import { Textarea } from '$lib/components/ui/textarea'
  import * as Select from '$lib/components/ui/native-select'
  import { ArrowUp, ArrowDown, Trash2, Plus } from '@lucide/svelte'
  import QuestionBank from './QuestionBank.svelte'
  import { questionSchema } from '$lib/design'
  let bank: QuestionBank
  import type { Paper, Question } from '$lib/design'
  let { paper = $bindable() }: { paper: Paper } = $props()
  const names = { choice: 'เลือกคำตอบเดียว', boolean: 'ถูกหรือผิด', short: 'ตอบสั้น' }
  function add(kind: Question['kind']) {
    const base = { prompt: '', points: 1 }
    paper.questions.push(
      kind === 'choice'
        ? { ...base, kind, options: ['', ''], key: 0 }
        : kind === 'boolean'
          ? { ...base, kind, key: true }
          : { ...base, kind, rubric: '' },
    )
  }
  function move(i: number, step: number) {
    const [question] = paper.questions.splice(i, 1)
    paper.questions.splice(i + step, 0, question)
  }
</script>

<section class="min-w-0 space-y-4 rounded-xl border bg-muted/30 p-3 md:p-5" aria-label="แบบทดสอบท้าย A2">
  <h2>แบบทดสอบท้าย A2</h2>
  <p class="text-sm">สอบได้หนึ่งครั้ง หมดเวลาส่งคำตอบที่บันทึกไว้ทันที นักเรียนส่งแล้วไปทำชิ้นงานต่อได้</p>
  <div class="grid gap-3 md:grid-cols-[10rem_1fr]">
    <label>เวลา (นาที)<Input type="number" min="1" max="180" bind:value={paper.minutes} /></label>
    <label class="min-w-0">
      เปิดผล<Select.Root class="w-full min-w-0" bind:value={paper.release}>
        <Select.Option value="graded">เมื่อตรวจครบทุกข้อ</Select.Option>
        <Select.Option value="teacher">เมื่อครูเปิดผลรายคน</Select.Option>
      </Select.Root>
    </label>
  </div>
  <QuestionBank bind:this={bank} bind:paper />
  {#each paper.questions as q, i (q)}
    <fieldset class="min-w-0 space-y-3 rounded-xl border bg-card p-3 md:p-4">
      <legend class="px-2 font-semibold text-primary">ข้อ {i + 1} · {names[q.kind]}</legend>
      <div class="flex flex-wrap items-center gap-2">
        <Button
          size="icon"
          variant="outline"
          aria-label={'เลื่อนขึ้นข้อ ' + (i + 1)}
          disabled={!i}
          onclick={() => move(i, -1)}
        >
          <ArrowUp />
        </Button>
        <Button
          size="icon"
          variant="outline"
          aria-label={'เลื่อนลงข้อ ' + (i + 1)}
          disabled={i === paper.questions.length - 1}
          onclick={() => move(i, 1)}
        >
          <ArrowDown />
        </Button>
        <Button
          variant="outline"
          disabled={!questionSchema.safeParse(q).success}
          onclick={() => bank.save(q)}
        >
          บันทึกข้อ {i + 1} เข้าคลัง
        </Button>
        <Button class="ml-auto" variant="ghost" onclick={() => paper.questions.splice(i, 1)}>
          <Trash2 />ลบข้อ {i + 1}
        </Button>
      </div>
      <div class="grid gap-3 md:grid-cols-[1fr_8rem]">
        <label>โจทย์ข้อ {i + 1}<Textarea rows={2} bind:value={q.prompt} /></label>
        <label>คะแนนข้อ {i + 1}<Input type="number" min="1" max="100" bind:value={q.points} /></label>
      </div>
      {#if q.kind === 'choice'}
        <p class="text-sm">เลือกวงกลมหน้าเฉลยที่ถูกต้อง</p>
        {#each q.options as _, j}
          <div class="flex items-center gap-2">
            <input
              class="size-5 shrink-0 accent-primary"
              type="radio"
              data-slot="answer-key"
              name={'key-' + i}
              aria-label={'เฉลยข้อ ' + (i + 1) + ' ตัวเลือก ' + (j + 1)}
              checked={q.key === j}
              onchange={() => (q.key = j)}
            />
            <Input
              aria-label={'ข้อ ' + (i + 1) + ' ตัวเลือก ' + (j + 1)}
              maxlength={300}
              bind:value={q.options[j]}
            />
          </div>
        {/each}
        <div class="flex flex-wrap gap-2">
          <Button variant="outline" disabled={q.options.length >= 6} onclick={() => q.options.push('')}>
            เพิ่มตัวเลือก
          </Button>
          <Button
            variant="ghost"
            disabled={q.options.length <= 2}
            onclick={() => {
              q.options.pop()
              if (q.key >= q.options.length) q.key = 0
            }}
          >
            ลบตัวเลือกท้าย
          </Button>
        </div>
      {:else if q.kind === 'boolean'}
        <label>
          เฉลยข้อ {i + 1}<Select.Root
            value={String(q.key)}
            onchange={(e) => (q.key = e.currentTarget.value === 'true')}
          >
            <Select.Option value="true">ถูก</Select.Option><Select.Option value="false">ผิด</Select.Option>
          </Select.Root>
        </label>
      {:else}
        <label>แนวตรวจสำหรับครู<Textarea bind:value={q.rubric} rows={2} /></label>
      {/if}
    </fieldset>
  {/each}
  <p class="font-semibold">
    {paper.questions.length} / 30 ข้อ · รวม {paper.questions.reduce((n, q) => n + (q.points || 0), 0)} คะแนน
  </p>
  <div class="flex flex-wrap gap-2">
    {#each ['choice', 'boolean', 'short'] as kind}
      <Button
        variant="outline"
        disabled={paper.questions.length >= 30}
        onclick={() => add(kind as Question['kind'])}
      >
        <Plus />{names[kind as Question['kind']]}
      </Button>
    {/each}
  </div>
</section>
