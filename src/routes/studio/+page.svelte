<script lang="ts">
  import * as Card from '$lib/components/ui/card'
  import * as Field from '$lib/components/ui/field'
  import * as Select from '$lib/components/ui/native-select'
  import { Button } from '$lib/components/ui/button'
  import { Input } from '$lib/components/ui/input'
  import { Textarea } from '$lib/components/ui/textarea'
  import { Checkbox } from '$lib/components/ui/checkbox'
  import { toast } from 'svelte-sonner'
  import * as Tabs from '$lib/components/ui/tabs'
  import * as Alert from '$lib/components/ui/alert'
  import PaperEditor from '$lib/studio/PaperEditor.svelte'
  import { publicQuestions, paperSchema, type Paper } from '$lib/design'
  import Preview from '$lib/studio/Preview.svelte'
  import ContentEditor from '$lib/studio/ContentEditor.svelte'
  import { Copy, FilePlus, Eye, Save, ArrowRight } from '@lucide/svelte'
  const steps = ['ข้อมูลและสื่อ', 'กระดานกิจกรรม', 'เกณฑ์ประเมิน', 'เปิดสอน']
  let busy = $state(false)
  import { onMount } from 'svelte'
  import {
    classroomDesign,
    fractions,
    legacyContent,
    newUnit,
    phases,
    validate,
    type Design,
  } from '$lib/design'
  import { api, message } from '$lib/api'
  let preview = $state(false)
  let template = $state('')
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
    if (busy) return
    busy = true
    try {
      await fn()
    } catch (e) {
      info = message(e)
    } finally {
      busy = false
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
    cachedPaper = undefined
    template = id
    version = id === 'blank' ? '' : id
    d =
      id === 'blank'
        ? newUnit()
        : JSON.parse(JSON.stringify(versions.find((v) => v.id === id)?.design ?? fractions()))
    page = 0
    saved = version ? JSON.stringify(d) : ''
    info = ''
  }
  let cachedPaper = $state<Paper>()
  function customize() {
    d.content ??= legacyContent(d)
    if (d.quiz) d.paper ??= cachedPaper ?? { minutes: 10, release: 'graded', questions: [] }
  }
  function toggleQuiz(value: boolean) {
    d.quiz = value
    if (value) customize()
    else {
      cachedPaper = d.paper
      delete d.paper
    }
  }
  function copyUnit() {
    d = JSON.parse(JSON.stringify(d))
    d.title += ' (สำเนา)'
    cachedPaper = undefined
    customize()
    version = ''
    saved = ''
    page = 0
    due = ''
    template = 'copy'
    info = 'กำลังสร้างหน่วยแยกจากต้นฉบับ'
  }
  async function save() {
    const step = page
    const result = await api('design', { design: d, version })
    versions = await api('versions')
    load(result.id)
    page = step
    toast.success('บันทึกหน่วยการเรียนรู้แล้ว')
    info = 'บันทึกรุ่น ' + version + ' แล้ว'
  }
</script>

<div class="flex flex-col gap-5">
  <div class="flex flex-wrap items-end justify-between gap-4">
    <div>
      <h1>ออกแบบหน่วย</h1>
      <p class="mt-1 text-sm text-muted-foreground">จัดกิจกรรมและกำหนดเกณฑ์ประเมินตามขั้น MACRO</p>
    </div>
    <div class="w-full sm:w-80">
      <Field.Field class="min-w-0 gap-2">
        <Field.Label for="template">ต้นแบบ</Field.Label><Select.Root
          class="w-full min-w-0"
          id="template"
          disabled={busy}
          value={template}
          onchange={(e) => load(e.currentTarget.value)}
        >
          <Select.Option value="">สร้างจากหน่วยเศษส่วน</Select.Option>
          <Select.Option value="blank">โครงว่างสำหรับวิชาใหม่</Select.Option>
          {#if template === 'copy'}<Select.Option value="copy">สำเนาที่ยังไม่บันทึก</Select.Option>{/if}
          {#each versions as v}<Select.Option value={v.id}>
              {v.design.title} · รุ่น {v.id}
            </Select.Option>{/each}
        </Select.Root>
      </Field.Field>
    </div>
  </div>
  <div class="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-3">
    <Button variant="outline" disabled={busy} onclick={() => load('blank')}>
      <FilePlus />สร้างหน่วยเปล่า
    </Button>
    <Button variant="outline" disabled={busy || !d.title.trim()} onclick={copyUnit}>
      <Copy />คัดลอกเป็นหน่วยใหม่
    </Button>
    <Button class="sm:ml-auto" variant="secondary" onclick={() => (preview = true)}>
      <Eye />ตัวอย่างมุมนักเรียน
    </Button>
  </div>
  <Preview
    bind:open={preview}
    design={classroomDesign(d)}
    questions={d.paper ? publicQuestions(d.paper) : []}
    selection={d.paper?.shuffle || d.paper?.mixOptions
      ? 'ตัวอย่างทั้งชุด · ตอนสอบใช้ ' +
        (d.paper.draw ?? d.paper.questions.length) +
        ' ข้อ' +
        (d.paper.shuffle ? ' · สุ่มลำดับข้อ' : '') +
        (d.paper.mixOptions ? ' · สลับตัวเลือก' : '')
      : ''}
    minutes={d.paper?.minutes}
  />
  <Tabs.Root value={String(page)} onValueChange={(v) => (page = Number(v))} class="min-w-0 gap-4">
    <Tabs.List class="grid h-auto! w-full grid-cols-2 gap-1 sm:grid-cols-4" aria-label="ขั้นตอนออกแบบหน่วย">
      {#each steps as title, i}<Tabs.Trigger class="min-h-10 whitespace-normal" value={String(i)}>
          {i + 1}
          {title}
        </Tabs.Trigger>{/each}
    </Tabs.List>
    <Tabs.Content value={String(page)}>
      <Card.Root>
        <Card.Header><Card.Title>{steps[page]}</Card.Title></Card.Header>
        <Card.Content>
          <fieldset disabled={busy} class="min-w-0">
            <Field.Group class="gap-5">
              {#if page === 0}
                <Field.Field class="min-w-0 gap-2">
                  <Field.Label for="title">ชื่อหน่วย</Field.Label><Input id="title" bind:value={d.title} />
                </Field.Field>
                <Field.Field class="min-w-0 gap-2">
                  <Field.Label for="prompt">โจทย์ตั้งต้น</Field.Label><Input
                    id="prompt"
                    bind:value={d.prompt}
                  />
                </Field.Field>
                <div class="grid gap-4 lg:grid-cols-2">
                  <Field.Field class="min-w-0 gap-2">
                    <Field.Label for="reading">บทอ่าน</Field.Label><Textarea
                      id="reading"
                      rows={5}
                      bind:value={d.reading}
                    ></Textarea>
                  </Field.Field>
                  <Field.Field class="min-w-0 gap-2">
                    <Field.Label for="alternative">กิจกรรมทดแทน</Field.Label><Textarea
                      id="alternative"
                      rows={5}
                      bind:value={d.alternative}
                    ></Textarea>
                  </Field.Field>
                </div>
                <Field.Field class="min-w-0 gap-2">
                  <Field.Label for="rights">สิทธิ์การใช้สื่อ</Field.Label><Input
                    id="rights"
                    bind:value={d.rights}
                  />
                </Field.Field>
                <div class="flex flex-wrap gap-5">
                  <Field.Field orientation="horizontal">
                    <Checkbox id="group" bind:checked={d.group} /><Field.Label for="group">
                      สร้างชิ้นงานกลุ่ม
                    </Field.Label>
                  </Field.Field>
                  <Field.Field orientation="horizontal">
                    <Checkbox id="quiz" checked={d.quiz} onCheckedChange={toggleQuiz} /><Field.Label
                      for="quiz"
                    >
                      เพิ่มแบบทดสอบท้าย A
                    </Field.Label>
                  </Field.Field>
                </div>
                {#if d.quiz && d.paper}
                  <PaperEditor bind:paper={d.paper} />
                {:else if d.quiz}
                  <p>รุ่นนี้ใช้ข้อสอบเศษส่วนเดิม 10 นาที การปรับเนื้อหาต้องสร้างชุดข้อสอบใหม่</p>
                  <Button variant="outline" onclick={customize}>สร้างชุดข้อสอบใหม่</Button>
                {/if}
              {:else if page === 1}
                <Field.Field class="min-w-0 gap-2">
                  <Field.Label for="quota">จำนวนงานเลือกขั้นต่ำ</Field.Label><Input
                    id="quota"
                    type="number"
                    min="1"
                    max="2"
                    bind:value={d.quota}
                  />
                </Field.Field>
                {#if d.content}
                  <ContentEditor bind:content={d.content} />
                {:else}
                  <Button variant="outline" onclick={customize}>ปรับคำสั่ง คำใบ้ และชิ้นงาน</Button>
                {/if}
                <h2>ลำดับและเวลากิจกรรม</h2>
                {#each d.activities as a, i}
                  <div class="grid gap-2 md:grid-cols-[1fr_8rem_8rem]">
                    <Field.Field class="min-w-0 gap-2">
                      <Field.Label for="activity-{i}">
                        F{i + 1} · {phases[i]} · {i === 7 || i === 8 ? 'งานเลือก' : 'บังคับ'}
                      </Field.Label><Input id="activity-{i}" bind:value={a.title} />
                    </Field.Field>
                    <Field.Field class="min-w-0 gap-2">
                      <Field.Label for="minutes-{i}">นาที</Field.Label><Input
                        id="minutes-{i}"
                        type="number"
                        bind:value={a.minutes}
                      />
                    </Field.Field>
                    <Field.Field class="min-w-0 gap-2">
                      <Field.Label for="after-{i}">หลังลำดับที่</Field.Label><Input
                        id="after-{i}"
                        type="number"
                        bind:value={a.after}
                      />
                    </Field.Field>
                  </div>{/each}
              {:else if page === 2}
                <h2>น้ำหนักพัฒนาการ</h2>
                <div class="grid grid-cols-3 gap-3 md:grid-cols-5">
                  {#each d.weights as _, i}<Field.Field class="min-w-0 gap-2">
                      <Field.Label for="weight-{i}">{'MACRO'[i]} %</Field.Label><Input
                        id="weight-{i}"
                        type="number"
                        bind:value={d.weights[i]}
                      />
                    </Field.Field>{/each}
                </div>
                <h2>เกณฑ์ O1</h2>
                {#each d.indicators as item, i}
                  <div class="grid md:grid-cols-3 gap-3">
                    <Field.Field class="min-w-0 gap-2">
                      <Field.Label for="indicator-{i}">I{i + 1}</Field.Label><Input
                        id="indicator-{i}"
                        bind:value={item.name}
                      />
                    </Field.Field>
                    <Field.Field class="min-w-0 gap-2">
                      <Field.Label for="criterion-{i}">เกณฑ์</Field.Label><Input
                        id="criterion-{i}"
                        bind:value={item.criterion}
                      />
                    </Field.Field>
                    <Field.Field class="min-w-0 gap-2">
                      <Field.Label for="percent-{i}">น้ำหนัก %</Field.Label><Input
                        id="percent-{i}"
                        type="number"
                        bind:value={item.weight}
                      />
                    </Field.Field>
                  </div>
                  <Field.Field orientation="horizontal">
                    <Checkbox
                      id="cover-{i}"
                      checked={d.activities[13].covers.includes(i + 1)}
                      onCheckedChange={(checked) => {
                        const a = d.activities[13]
                        a.covers = checked ? [...a.covers, i + 1] : a.covers.filter((n) => n !== i + 1)
                      }}
                    /><Field.Label for="cover-{i}">ประเมิน I{i + 1} ใน O1</Field.Label>
                  </Field.Field>
                {/each}
              {:else}
                <h2>{d.title} · 15 กิจกรรม</h2>
                <Field.Field class="min-w-0 gap-2">
                  <Field.Label for="class">ห้องเรียน</Field.Label><Select.Root
                    class="w-full min-w-0"
                    id="class"
                    bind:value={classId}
                  >
                    {#each rooms as r}<Select.Option value={r.id}>{r.class_code}</Select.Option>{/each}
                  </Select.Root>
                </Field.Field>
                <Field.Field class="min-w-0 gap-2">
                  <Field.Label for="due">กำหนดส่ง</Field.Label><Input
                    id="due"
                    type="date"
                    bind:value={due}
                  />
                </Field.Field>
                {#if saved !== JSON.stringify(d)}<p>บันทึกรุ่นก่อนเปิดสอน</p>{:else}
                  <Button
                    disabled={!classId || !due || !!report.errors.length}
                    onclick={() =>
                      run(async () => {
                        const res = await api('open', { classId, due, version })
                        info = 'เปิดสอนสำเร็จ รหัส ' + res.id
                      })}
                  >
                    เปิดสอนห้องนี้
                  </Button>{/if}
              {/if}
            </Field.Group>
          </fieldset>
          {#if report.errors.length}<Alert.Root class="mt-4" variant="destructive">
              <Alert.Title>ตรวจสอบข้อมูลก่อนเปิดสอน</Alert.Title><Alert.Description>
                {report.errors.join(' · ')}
              </Alert.Description>
            </Alert.Root>{/if}
          {#if report.warnings.length}<p class="mt-4">{report.warnings.join(' · ')}</p>{/if}
        </Card.Content>
        <Card.Footer class="flex flex-wrap gap-3">
          <Button
            variant="outline"
            disabled={busy || (!!d.paper && !paperSchema.safeParse(d.paper).success)}
            onclick={() => run(save)}
          >
            <Save data-icon="inline-start" />บันทึกรุ่นใหม่
          </Button>
          {#if page < 3}<Button onclick={() => page++}>
              ถัดไป<ArrowRight data-icon="inline-end" />
            </Button>{/if}
          <Button variant="link" href="/portal">กลับห้องของฉัน</Button>
        </Card.Footer>
      </Card.Root>
    </Tabs.Content>
  </Tabs.Root>
  <p role="status">{info}</p>
</div>
