<script lang="ts">
  import Analytics from '$lib/learning/Analytics.svelte'
  import { tick } from 'svelte'
  import type { ExamSummary } from '$lib/exam'
  import ExamPanel from '$lib/learning/Exam.svelte'
  import type { Exam } from '$lib/exam'
  import LessonHeader from '$lib/learning/LessonHeader.svelte'
  import type { Phase } from '$lib/learning/summary'
  import * as Card from '$lib/components/ui/card'
  import * as Field from '$lib/components/ui/field'
  import * as Select from '$lib/components/ui/native-select'
  import { Button } from '$lib/components/ui/button'
  import { Badge } from '$lib/components/ui/badge'
  import Outcome from '$lib/Outcome.svelte'
  import Registry from '$lib/Registry.svelte'
  import Review from '$lib/Review.svelte'
  import type { ReviewView } from '$lib/lesson'
  import Artifact from '$lib/Artifact.svelte'
  import type { Work } from '$lib/lesson'
  import { onMount } from 'svelte'
  import { api, message } from '$lib/api'
  import Task from '$lib/Task.svelte'
  import type { PageProps } from './$types'
  import type { Student } from '$lib/lesson'
  import { legacyContent, type Design } from '$lib/design'
  let { data }: PageProps = $props()
  type View = {
    analytics?: ExamSummary
    exam?: Exam
    receipts: { item_code: string; score: string; status: string }[]
    review: ReviewView
    works: Work[]
    revision: number
    teacher: boolean
    id: string
    roster?: { id: string; display_name: string; phase: string }[]
    peers: { name: string; role: string; percent: number }[]
    p: Student
    design: Design
    phase: Phase
    level: string
    percent: number
    missing: number[]
    elective: number
    questions: { text: string; liked: boolean; mine: boolean; likes: number }[]
    topics?: { text: string; votes: number }[]
    closed: boolean
    mapping?: number[]
  }
  let v = $state<View>(),
    student = $state(''),
    error = $state(''),
    score = $state<number>(),
    mapping = $state([0, 1, 1, 2, 2]),
    now = $state(Date.now())
  let content = $derived(v ? (v.design.content ?? legacyContent(v.design)) : undefined)
  let pending = 0
  async function refresh() {
    const n = ++pending
    try {
      const next = await api('lesson', { run: data.run, member: data.member, action: 'view', student })
      if (
        n === pending &&
        (!v ||
          next.revision !== v.revision ||
          next.id !== v.id ||
          JSON.stringify(v.receipts) !== JSON.stringify(next.receipts) ||
          JSON.stringify(v.roster) !== JSON.stringify(next.roster))
      )
        v = next
    } catch (e) {
      if ((e as { status: number }).status === 403) v = undefined
      error = message(e)
    }
  }
  async function inspect(id: string) {
    student = id
    v = undefined
    await refresh()
    await tick()
    const section = document.getElementById('quiz') ?? document.getElementById('student')
    section?.focus()
    section?.scrollIntoView({ block: 'start' })
  }
  async function act(action: string, d: object = {}) {
    error = ''
    try {
      const res = await api('lesson', { run: data.run, member: data.member, action, student, ...d })
      await refresh()
      return res
    } catch (e) {
      if ((e as { field?: string }).field && action !== 'approve') throw e
      error = message(e)
      return false
    }
  }
  onMount(() => {
    let socket: WebSocket | undefined,
      stopped = false,
      retry: ReturnType<typeof setTimeout>
    function connect() {
      if (stopped) return
      const url = new URL('/live/' + data.run, location.href)
      url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
      socket = new WebSocket(url)
      socket.onmessage = () => {
        if (!document.hidden && navigator.onLine) void refresh()
      }
      socket.onclose = (e) => {
        if (stopped) return
        if (e.code === 1008) {
          v = undefined
          void refresh()
          return
        }
        retry = setTimeout(connect, 5000)
      }
    }
    function visible() {
      if (!document.hidden && navigator.onLine) void refresh()
    }
    function reconnect() {
      error = ''
      visible()
    }
    window.addEventListener('online', reconnect)
    void refresh()
    connect()
    document.addEventListener('visibilitychange', visible)
    let ticks = 0
    const timer = setInterval(() => {
      now = Date.now()
      if (socket?.readyState !== WebSocket.OPEN || v?.phase === 'DONE' || ++ticks % 15 === 0) visible()
    }, 1000)
    return () => {
      stopped = true
      window.removeEventListener('online', reconnect)
      clearInterval(timer)
      clearTimeout(retry)
      socket?.close()
      document.removeEventListener('visibilitychange', visible)
    }
  })
</script>

<div class="stack">
  <p role="alert" class={data.user.role === 'TEACHER' ? 'sticky top-0 bg-background' : 'bg-background'}>
    {error}
  </p>
  {#if v}
    {#if !v.teacher}
      <LessonHeader state={{ ...v, asked: v.questions.some((q) => q.mine), voting: !!v.topics }} />
    {:else}
      <h1>{v.design.title}</h1>
      <div class="grid grid-cols-5 gap-2">
        {#each ['M', 'A', 'C', 'R', 'O'] as phase}
          <strong
            class={[
              'text-center rounded-lg py-2',
              v.phase.startsWith(phase) ? 'bg-[#145854] text-white' : 'soft',
            ]}
          >
            {phase}
          </strong>{/each}
      </div>
      <details class="card">
        <summary>เกณฑ์ประเมิน</summary>{#each v.design.indicators as i}<p>
            {i.name} · {i.criterion} ({i.weight}%)
          </p>{/each}
      </details>
      <Card.Root>
        <Card.Header>
          <Card.Title>ภาพรวมห้องเรียน</Card.Title>
          <Card.Description>ผู้เรียน {v.roster?.length ?? 0} คน แยกตามขั้นปัจจุบัน</Card.Description>
        </Card.Header>
        <Card.Content class="grid grid-cols-3 gap-2 sm:grid-cols-7">
          {#each ['M', 'A1', 'A2', 'C', 'R', 'O', 'DONE'] as stage}
            <div class="flex flex-col items-center gap-2 rounded-lg bg-muted p-3">
              <Badge variant={v.phase === stage ? 'default' : 'outline'}>{stage}</Badge>
              <strong class="text-xl">{v.roster?.filter((m) => m.phase === stage).length ?? 0}</strong>
            </div>
          {/each}
        </Card.Content>
        <Card.Footer>
          <Field.Field>
            <Field.Label for="student">เลือกผู้เรียน</Field.Label>
            <Select.Root
              id="student"
              class="w-full"
              value={v.id}
              onchange={(e) => {
                student = e.currentTarget.value
                v = undefined
                void refresh()
              }}
            >
              {#each v.roster ?? [] as m}<Select.Option value={m.id}>
                  {m.display_name} · {m.phase}
                </Select.Option>{/each}
            </Select.Root>
          </Field.Field>
        </Card.Footer>
      </Card.Root>
      {#if v.analytics}<Analytics data={v.analytics} {inspect} />{/if}
    {/if}
    {#key v.id}
      <div class={v.teacher ? 'stack' : 'grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]'}>
        {#if !v.teacher}
          <aside class="min-w-0 lg:col-start-2 lg:row-start-1 lg:sticky lg:top-4">
            <details class="card stack">
              <summary class="font-semibold">เกณฑ์ประเมิน</summary>
              {#each v.design.indicators as i}
                <div class="border-t pt-3">
                  <strong>{i.name} · {i.weight}%</strong>
                  <p>{i.criterion}</p>
                </div>
              {/each}
            </details>
            {#if v.mapping && v.topics}
              <details class="card stack mt-3">
                <summary class="font-semibold">หัวข้อที่ครูยืนยัน</summary>
                {#each v.mapping as topic, i}<p>Q{i + 1} · {v.topics[topic].text}</p>{/each}
              </details>
            {/if}
          </aside>
        {/if}
        <div class="stack min-w-0 lg:row-start-1">
          <details id="stage-M" class="card stack" open={v.phase === 'M' || v.phase === 'A1'}>
            <summary class="font-bold">M · {v.teacher ? v.design.prompt : 'ตั้งคำถาม'}</summary>
            <p>{v.design.reading}</p>
            <p>{v.design.alternative}</p>
            {#if !v.teacher && !v.p.read}<button id="read" onclick={() => act('read')}>
                อ่านแล้ว
              </button>{/if}
            <h2>กระดานคำถาม</h2>
            {#each v.questions as q, index}<div class="row">
                <p>{q.mine ? 'ฉัน · ' : ''}{q.text}</p>
                <button
                  class="soft"
                  disabled={v.teacher || v.closed || q.liked}
                  onclick={() => act('like', { index })}
                >
                  ♥ {q.likes}
                </button>
              </div>{/each}
            {#if !v.topics}
              {#if v.teacher}<Task
                  label="เปิดโหวต"
                  fields={{ a: 'หัวข้อ 1', b: 'หัวข้อ 2', c: 'หัวข้อ 3' }}
                  submit={(d) => act('topics', { topics: [d.a, d.b, d.c] })}
                />
              {:else if v.p.read}<Task
                  label="ส่งคำถาม"
                  fields={{ text: 'ทำไม… / จะเกิดอะไรขึ้นถ้า… / เราจะ…ได้อย่างไร' }}
                  submit={(d) => act('question', d)}
                />{/if}
            {:else}
              {#each v.topics as t, index}<button
                  data-vote
                  class="soft mr-2"
                  disabled={v.teacher || v.closed || v.p.vote !== undefined}
                  onclick={() => act('vote', { index })}
                >
                  {t.text} · {t.votes} เสียง
                </button>{/each}
              {#if v.teacher && !v.closed}<Button onclick={() => act('close')}>ปิดโหวต</Button>
              {:else if v.teacher && !v.mapping}
                {#each mapping as _, i}<label>
                    Q{i + 1}<select bind:value={mapping[i]}>
                      {#each v.topics as t, j}<option value={j}>{t.text}</option>{/each}
                    </select>
                  </label>{/each}
                <Button onclick={() => act('map', { mapping })}>ยืนยันโจทย์และจับคู่</Button>{/if}
            {/if}
            {#if v.p.k}<p>K · {v.p.k}</p>
              <p>W · {v.p.w}</p>
            {:else if !v.teacher}<Task
                label="บันทึก K/W"
                fields={{ k: 'สิ่งที่รู้แล้ว', w: 'สิ่งที่อยากรู้' }}
                submit={(d) => act('kw', d)}
              />{/if}
            {#if v.teacher && v.phase === 'M' && v.closed}<Task
                label="รับรองกิจกรรมทดแทน"
                fields={{ text: 'หลักฐานชดเชย' }}
                submit={(d) => act('makeup', d)}
              />{/if}
            {#if v.phase === 'A1'}
              {#if v.teacher && !v.p.diagnosis}<label>
                  คะแนนวินิจฉัย (เว้นว่างได้)<input type="number" bind:value={score} />
                </label><Task
                  label="รับรอง A1"
                  fields={{ text: 'หลักฐานจาก K/W' }}
                  submit={(d) => act('diagnose', { ...d, score: score ?? null })}
                />
              {:else}<p>รอครูตรวจ K/W และยืนยันโจทย์</p>{/if}
            {/if}
          </details>
          {#if v.teacher && !v.p.team}<Task
              label="จัดกลุ่ม"
              fields={{ team: 'ชื่อกลุ่ม', text: 'บทบาท' }}
              submit={(d) => act('team', d)}
            />{/if}
          {#each v.peers as peer}<p>{peer.name} · {peer.role} · {peer.percent}%</p>{/each}
          {#if v.mapping && v.p.diagnosis}
            <details id="stage-A" class="card stack" open={v.phase === 'A2'}>
              <summary class="font-bold">
                A · {v.level} · {v.teacher ? '' : 'ภารกิจ '}{v.percent}%
              </summary>
              {#each v.missing as q}<a class="btn soft mr-2" href={'#q' + q}>ไป Q{q}</a>{/each}
              {#if v.elective}<p>ยังขาดงานเลือก {v.elective} ชิ้น</p>{/if}
              {#each [1, 2, 3, 4, 5] as q}
                {#if v.design.activities[q + 3].paths.includes(v.level)}
                  <section class="stack py-3 border-t border-black/10" id={'q' + q}>
                    <h3>{v.design.activities[q + 3].title} · {v.topics?.[v.mapping[q - 1]].text}</h3>
                    {#if v.design.content}<p class="whitespace-pre-wrap">
                        {v.design.content.quests[q - 1].instruction}
                      </p>{/if}
                    {#if v.p.quests[q]}<p>{v.p.quests[q]}</p>
                    {:else if !v.teacher && v.phase === 'A2'}
                      {#each (content?.quests[q - 1].hints ?? []).slice(0, v.p.hints[q] ?? 0) as hint}<p>
                          {hint}
                        </p>{/each}
                      {#if (v.p.hints[q] ?? 0) < (content?.quests[q - 1].hints.length ?? 0)}<button
                          class="soft"
                          onclick={() => act('hint', { q, level: (v?.p.hints[q] ?? 0) + 1 })}
                        >
                          คำใบ้
                        </button>{/if}
                      <Task
                        label={'ส่ง Q' + q}
                        fields={{ text: 'คำตอบ' }}
                        submit={(d) => act('quest', { ...d, q })}
                      />
                    {/if}
                  </section>{/if}{/each}
              {#if !v.teacher && !v.design.content && v.design.quiz && v.percent === 100 && !v.p.quiz?.done}
                <div class="stack" id="quiz">
                  {#if !v.p.quiz}<button onclick={() => act('start')}>เริ่มสอบ 10 นาที</button>{:else}
                    <p>
                      2/4 เท่ากับเท่าไร · เหลือ {Math.max(0, Math.ceil((v.p.quiz.end - now) / 1000))} วินาที
                    </p>
                    <p>บันทึกแล้ว {v.p.quiz.answer}</p>
                    <Task
                      label="บันทึกคำตอบ"
                      fields={{ text: 'เศษส่วนอย่างต่ำ' }}
                      submit={(d) => act('answer', d)}
                    />
                    <button onclick={() => act('finish')}>ส่งข้อสอบ</button>{/if}
                </div>{/if}
            </details>
          {/if}
          {#if v.exam}{#key v.exam.round}<ExamPanel
                exam={v.exam}
                id={v.id}
                teacher={v.teacher}
                {act}
                {refresh}
              />{/key}{/if}
          {#if v.teacher}<h2>ขั้นปัจจุบัน · {v.phase}</h2>{/if}
          {#if ['C', 'R', 'O', 'DONE'].includes(v.phase)}<Artifact
              assignment={v.design.content?.artifact}
              works={v.works}
              p={v.p}
              run={data.run}
              member={data.member}
              teacher={v.teacher}
              {act}
              {refresh}
            />{/if}
          {#if ['R', 'O', 'DONE'].includes(v.phase)}<Review
              p={v.p}
              directions={v.design.content
                ? v.design.activities.slice(10, 13).map((a) => a.title)
                : undefined}
              review={v.review}
              teacher={v.teacher}
              {act}
            />{/if}
          {#if ['O', 'DONE'].includes(v.phase)}<Outcome
              p={v.p}
              teacher={v.teacher}
              design={v.design}
              {act}
            />{/if}
          {#if v.p.result}<section class="card stack">
              <h3>สถานะทะเบียน · รุ่น {v.p.result.version}</h3>
              {#each v.receipts as receipt}<p>
                  {receipt.item_code} · {receipt.score} · {receipt.status}
                </p>{:else}<p>ยังไม่ได้ออกไฟล์</p>{/each}
            </section>{/if}
        </div>
      </div>
    {/key}
    {#if v.teacher}<Registry run={data.run} />{/if}
  {:else if !error}<p role="status">กำลังเปิดบทเรียน</p>
  {/if}
</div>
