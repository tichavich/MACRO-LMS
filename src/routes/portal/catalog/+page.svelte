<script lang="ts">
  import * as Card from '$lib/components/ui/card'
  import * as Field from '$lib/components/ui/field'
  import * as Select from '$lib/components/ui/native-select'
  import { Button } from '$lib/components/ui/button'
  import { Input } from '$lib/components/ui/input'
  import { Textarea } from '$lib/components/ui/textarea'
  import { Checkbox } from '$lib/components/ui/checkbox'
  import { toast } from 'svelte-sonner'
  import * as Dialog from '$lib/components/ui/dialog'
  import { Save, ExternalLink } from '@lucide/svelte'
  let confirmRemove = $state(false)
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
      toast.success(info)
    } catch (e) {
      info = message(e)
    } finally {
      busy = false
    }
  }
</script>

<div class="flex flex-col gap-5">
  <h1>จัดการหลักสูตรสาธารณะ</h1>
  <p class="text-sm text-muted-foreground">
    ใส่เฉพาะข้อมูลที่อนุญาตให้บุคคลทั่วไปอ่านได้ ห้ามใส่รายชื่อ ข้อมูลติดต่อ หรือผลงานของนักเรียน
  </p>
  <Field.Field class="min-w-0 gap-2">
    <Field.Label for="listing">เลือกหลักสูตร</Field.Label><Select.Root
      class="w-full min-w-0"
      id="listing"
      disabled={busy}
      value={current?.id ?? ''}
      onchange={(e) => select(data.entries.find((x) => x.id === e.currentTarget.value))}
    >
      <Select.Option value="">สร้างหลักสูตรใหม่</Select.Option>
      {#each data.entries as item}<Select.Option value={item.id}>
          {item.draft.title} · {item.online ? 'เผยแพร่แล้ว' : 'ฉบับร่าง'}
        </Select.Option>{/each}
    </Select.Root>
  </Field.Field>
  <form
    class="min-w-0"
    onsubmit={(e) => {
      e.preventDefault()
      void update(current ? 'save' : 'create')
    }}
    oninput={() => (confirmed = false)}
  >
    <Card.Root>
      <Card.Header><Card.Title>รายละเอียดหลักสูตร</Card.Title></Card.Header>
      <Card.Content>
        <fieldset class="min-w-0" disabled={busy}>
          <Field.Group class="gap-5">
            <Field.Field class="min-w-0 gap-2">
              <Field.Label for="title">ชื่อหลักสูตร</Field.Label><Input
                id="title"
                required
                maxlength={100}
                bind:value={d.title}
              />
            </Field.Field>
            <div class="grid gap-4 sm:grid-cols-2">
              <Field.Field class="min-w-0 gap-2">
                <Field.Label for="grade">ระดับชั้น</Field.Label><Input
                  id="grade"
                  required
                  maxlength={30}
                  placeholder="ม.1"
                  bind:value={d.grade}
                />
              </Field.Field>
              <Field.Field class="min-w-0 gap-2">
                <Field.Label for="subject">กลุ่มสาระ</Field.Label><Input
                  id="subject"
                  required
                  maxlength={60}
                  bind:value={d.subject}
                />
              </Field.Field>
              <Field.Field class="min-w-0 gap-2">
                <Field.Label for="instructor">ชื่อผู้สอนที่ใช้แสดง</Field.Label><Input
                  id="instructor"
                  required
                  maxlength={80}
                  bind:value={d.instructor}
                />
              </Field.Field>
              <Field.Field class="min-w-0 gap-2">
                <Field.Label for="hours">จำนวนชั่วโมง</Field.Label><Input
                  id="hours"
                  type="number"
                  required
                  min="1"
                  max="999"
                  bind:value={d.hours}
                />
              </Field.Field>
              <Field.Field class="min-w-0 gap-2">
                <Field.Label for="cover">ภาพปก</Field.Label><Select.Root
                  class="w-full min-w-0"
                  id="cover"
                  bind:value={d.cover}
                >
                  {#each covers as cover, i}<Select.Option value={cover}>
                      {coverLabels[i]}
                    </Select.Option>{/each}
                </Select.Root>
              </Field.Field>
              <img
                src={'/art/' + d.cover + '.svg'}
                alt="ตัวอย่างภาพปก"
                class="max-w-60 w-full rounded-xl"
              />
            </div>
            <Field.Field class="min-w-0 gap-2">
              <Field.Label for="summary">คำอธิบาย</Field.Label><Textarea
                id="summary"
                required
                maxlength={650}
                bind:value={d.summary}
              ></Textarea>
            </Field.Field>
            <div class="grid gap-4 sm:grid-cols-2">
              <Field.Field class="min-w-0 gap-2">
                <Field.Label for="goals">จุดประสงค์ (หนึ่งข้อต่อบรรทัด สูงสุด 15 ข้อ)</Field.Label><Textarea
                  id="goals"
                  required
                  bind:value={goals}
                ></Textarea>
              </Field.Field>
              <Field.Field class="min-w-0 gap-2">
                <Field.Label for="units">
                  หน่วยการเรียนรู้ (หนึ่งหน่วยต่อบรรทัด สูงสุด 50 หน่วย)
                </Field.Label><Textarea id="units" required bind:value={units}></Textarea>
              </Field.Field>
            </div>
            <Field.Field class="min-w-0 gap-2">
              <Field.Label for="assessment">เกณฑ์การประเมิน</Field.Label><Textarea
                id="assessment"
                required
                maxlength={600}
                bind:value={d.assessment}
              ></Textarea>
            </Field.Field>
            <Field.Field orientation="horizontal">
              <Checkbox id="featured" bind:checked={d.featured} /><Field.Label for="featured">
                แสดงในหลักสูตรแนะนำ
              </Field.Label>
            </Field.Field>
          </Field.Group>
        </fieldset>
      </Card.Content>
      <Card.Footer>
        <Button type="submit" disabled={busy}><Save data-icon="inline-start" />บันทึกร่าง</Button>
      </Card.Footer>
    </Card.Root>
  </form>
  <p role="status">{info}</p>
  {#if current}
    <Card.Root>
      <Card.Content class="flex flex-col items-start gap-4">
        <h2>{current.online ? 'มีฉบับเผยแพร่อยู่' : 'ยังไม่เผยแพร่'}</h2>
        {#if saved}
          <Field.Field orientation="horizontal">
            <Checkbox id="confirmed" bind:checked={confirmed} /><Field.Label for="confirmed">
              ตรวจข้อมูลทุกช่องแล้วและอนุญาตให้เผยแพร่สู่สาธารณะ
            </Field.Label>
          </Field.Field>
          <Button disabled={busy || !confirmed} onclick={() => update('publish')}>ยืนยันเผยแพร่</Button>
        {:else}<p>กรุณาบันทึกร่างก่อนเผยแพร่</p>{/if}
        {#if current.online}<div class="row">
            <Button variant="outline" href={'/courses/' + current.id} data-sveltekit-reload>
              ดูฉบับสาธารณะ<ExternalLink data-icon="inline-end" />
            </Button>

            <Button disabled={busy} variant="destructive" onclick={() => (confirmRemove = true)}>
              ถอนการเผยแพร่
            </Button>
            <Dialog.Root bind:open={confirmRemove}>
              <Dialog.Content>
                <Dialog.Header>
                  <Dialog.Title>ถอนการเผยแพร่หลักสูตรนี้หรือไม่</Dialog.Title>
                  <Dialog.Description>ผู้เข้าชมจะไม่เห็นหลักสูตรนี้บนเว็บไซต์จนกว่าจะเผยแพร่อีกครั้ง</Dialog.Description>
                </Dialog.Header>
                <Dialog.Footer>
                  <Button variant="outline" onclick={() => (confirmRemove = false)}>ยกเลิก</Button>
                  <Button
                    variant="destructive"
                    onclick={() => {
                      confirmRemove = false
                      void update('unpublish')
                    }}
                  >
                    ยืนยันถอนการเผยแพร่
                  </Button>
                </Dialog.Footer>
              </Dialog.Content>
            </Dialog.Root>
          </div>{/if}
      </Card.Content>
    </Card.Root>
  {/if}
  <Button href="/portal" variant="link" class="self-start">กลับห้องของฉัน</Button>
</div>
