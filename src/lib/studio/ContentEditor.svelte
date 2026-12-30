<script lang="ts">
  import type { Content } from '$lib/design'
  import { Button } from '$lib/components/ui/button'
  import { Input } from '$lib/components/ui/input'
  import { Textarea } from '$lib/components/ui/textarea'
  import * as Field from '$lib/components/ui/field'
  import { Lightbulb, Plus, X } from '@lucide/svelte'
  let { content = $bindable() }: { content: Content } = $props()
</script>

<div class="grid min-w-0 gap-4">
  <div>
    <h2>เนื้อหาสำหรับผู้เรียน</h2>
    <p class="text-sm text-muted-foreground">
      เขียนคำสั่งแต่ละภารกิจและเพิ่มคำใบ้ได้สูงสุด 3 ระดับ ผู้เรียนเปิดดูได้ทีละระดับ
    </p>
  </div>
  {#each content.quests as quest, i}
    <section class="grid min-w-0 gap-3 rounded-xl border p-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h3>Q{i + 1} · {i < 3 ? 'ภารกิจบังคับ' : 'ภารกิจเลือก'}</h3>
        <Button
          variant="outline"
          size="sm"
          disabled={quest.hints.length >= 3}
          aria-label={'เพิ่มคำใบ้ Q' + (i + 1)}
          onclick={() => quest.hints.push('')}
        >
          <Plus />เพิ่มคำใบ้
        </Button>
      </div>
      <Field.Field class="gap-2">
        <Field.Label for={'instruction-' + i}>คำสั่ง Q{i + 1}</Field.Label>
        <Textarea rows={2} id={'instruction-' + i} bind:value={quest.instruction} />
      </Field.Field>
      {#each quest.hints as _, j}
        <div class="flex items-center gap-2">
          <Lightbulb class="size-4 shrink-0 text-primary" />
          <Input
            aria-label={'คำใบ้ Q' + (i + 1) + ' ระดับ ' + (j + 1)}
            placeholder={'คำใบ้ระดับ ' + (j + 1)}
            bind:value={quest.hints[j]}
          />
          <Button
            size="icon"
            variant="ghost"
            aria-label={'ลบคำใบ้ Q' + (i + 1) + ' ระดับ ' + (j + 1)}
            onclick={() => quest.hints.splice(j, 1)}
          >
            <X />
          </Button>
        </div>
      {/each}
    </section>
  {/each}
  <section class="grid min-w-0 gap-3 rounded-xl border bg-muted/40 p-4">
    <h3>C · ชิ้นงาน</h3>
    <Field.Field class="gap-2">
      <Field.Label for="work-name">ชื่อชิ้นงาน</Field.Label><Input
        id="work-name"
        bind:value={content.artifact.title}
      />
    </Field.Field>
    <Field.Field class="gap-2">
      <Field.Label for="work-task">คำสั่งชิ้นงาน</Field.Label><Textarea
        id="work-task"
        bind:value={content.artifact.instruction}
      />
    </Field.Field>
  </section>
</div>
