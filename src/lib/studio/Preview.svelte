<script lang="ts">
  import * as Dialog from '$lib/components/ui/dialog'
  import { Badge } from '$lib/components/ui/badge'
  import { legacyContent, type Design, type PublicQuestion, paths } from '$lib/design'
  import * as Select from '$lib/components/ui/native-select'
  let {
    design,
    questions,
    selection,
    minutes,
    open = $bindable(),
  }: {
    questions: PublicQuestion[]
    selection: string
    minutes?: number
    design: Design
    open: boolean
  } = $props()
  let level = $state('CORE')
  let content = $derived(design.content ?? legacyContent(design))
</script>

<Dialog.Root bind:open>
  <Dialog.Content class="max-h-[90dvh] grid-cols-1 gap-4 overflow-y-auto sm:max-w-2xl">
    <Dialog.Header>
      <Dialog.Title>ตัวอย่างมุมนักเรียน</Dialog.Title>
      <Dialog.Description>ตัวอย่างเนื้อหาก่อนเปิดสอน หัวข้อที่ห้องโหวตจะแสดงเมื่อครูยืนยันโจทย์</Dialog.Description>
    </Dialog.Header>
    <div class="min-w-0 space-y-2 rounded-xl bg-secondary p-4 text-secondary-foreground">
      <h2>{design.title || 'ยังไม่มีชื่อหน่วย'}</h2>
      <p>{design.prompt}</p>
    </div>
    <section class="space-y-2">
      <h3>M · ตั้งคำถาม</h3>
      <p>{design.reading}</p>
      <p>{design.alternative}</p>
    </section>
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h3>A · ทำภารกิจ</h3>
      <Select.Root aria-label="เส้นทางในตัวอย่าง" bind:value={level}>
        {#each paths as path}<Select.Option value={path}>{path}</Select.Option>{/each}
      </Select.Root>
    </div>
    {#each content.quests as quest, i}
      {#if design.activities[i + 4].paths.includes(level)}
        <div class="space-y-2 rounded-xl border p-4">
          <Badge variant="secondary">{i < 3 ? 'งานบังคับ' : 'งานเลือก'}</Badge>
          <p class="font-semibold">{design.activities[i + 4].title}</p>
          <p>{quest.instruction}</p>
          {#each quest.hints as hint, j}<details>
              <summary class="cursor-pointer text-primary">คำใบ้ระดับ {j + 1}</summary>
              <p>{hint}</p>
            </details>{/each}
        </div>
      {/if}
    {/each}
    {#if design.quiz}
      <section class="space-y-3 rounded-xl border p-4">
        <h3>แบบทดสอบท้าย A2 · {minutes ?? 10} นาที</h3>
        {#if selection}<p>{selection}</p>{/if}
        {#each questions as q, i}
          <p>{i + 1}. {q.prompt} ({q.points} คะแนน)</p>
          {#if q.kind === 'short'}<p>ตอบสั้น</p>
          {:else}<ol class="list-inside list-decimal">
              {#each q.options ?? ['ถูก', 'ผิด'] as item}<li>{item}</li>{/each}
            </ol>{/if}
        {:else}<p>{design.content ? 'ยังไม่ได้เพิ่มข้อสอบ' : 'ข้อสอบเศษส่วนเดิม'}</p>{/each}
      </section>
    {/if}
    <section>
      <h3>C · {content.artifact.title}</h3>
      <p>{content.artifact.instruction}</p>
    </section>
    <section>
      <h3>R · แลกเปลี่ยนและสะท้อนคิด</h3>
      {#each design.activities.slice(10, 13) as a}<p>{a.title}</p>{/each}
    </section>
    <section class="space-y-2">
      <h3>O · นำไปใช้จริง</h3>
      {#each design.activities.slice(13) as a}<p>{a.title}</p>{/each}
      {#each design.indicators as item}<p>{item.name} · {item.criterion} ({item.weight}%)</p>{/each}
    </section>
  </Dialog.Content>
</Dialog.Root>
