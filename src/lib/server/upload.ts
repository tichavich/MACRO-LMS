import { PDFDocument, PDFDict, PDFArray, PDFRawStream, PDFName } from 'pdf-lib'
import sharp from 'sharp'
import { requireThat } from './access'
const limit = 400 * 1024
const blocked = new Set([
  'OpenAction',
  'AA',
  'JS',
  'JavaScript',
  'Launch',
  'EmbeddedFiles',
  'EmbeddedFile',
  'Filespec',
  'RichMedia',
  'URI',
  'SubmitForm',
  'ImportData',
  'GoToR',
  'GoToE',
  'AcroForm',
  'XFA',
  'Sound',
  'Movie',
  'EF',
  'FileAttachment',
  'Metadata',
  'A',
])
// Accept static pages only. Inspect parsed names, including nested objects and streams.
function inspect(value: unknown, depth = 0) {
  if (depth > 50) throw Error()
  if (value instanceof PDFName && blocked.has(value.decodeText())) throw Error()
  if (value instanceof PDFRawStream) inspect(value.dict, depth + 1)
  if (value instanceof PDFDict)
    for (const [k, v] of value.entries()) {
      inspect(k, depth + 1)
      inspect(v, depth + 1)
    }
  if (value instanceof PDFArray) for (const item of value.asArray()) inspect(item, depth + 1)
}
// Drain rejected uploads within the adapter's body limit so the next request can reuse the socket.
export async function readUpload(request: Request) {
  const reader = request.body?.getReader()
  requireThat(reader, 415)
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size <= limit) chunks.push(value)
  }
  requireThat(size <= limit, 413, 'ไฟล์เกิน 400 KiB')
  return Buffer.concat(chunks)
}
export async function cleanUpload(request: Request, data: Buffer) {
  const mime = request.headers.get('content-type'),
    ext = request.headers.get('x-file-extension')
  requireThat(
    mime &&
      ['application/pdf', 'image/jpeg', 'image/png'].includes(mime) &&
      (ext === null ||
        ['application/pdf:pdf', 'image/png:png', 'image/jpeg:jpg', 'image/jpeg:jpeg'].includes(
          mime + ':' + ext,
        )),
    415,
    'ใช้ไฟล์ PDF, JPG หรือ PNG',
  )
  let content: Buffer
  try {
    if (mime === 'application/pdf') {
      if (
        !data.subarray(0, 5).equals(Buffer.from('%PDF-')) ||
        !data.subarray(-32).toString('latin1').trimEnd().endsWith('%%EOF')
      )
        throw Error()
      const doc = await PDFDocument.load(data, { throwOnInvalidObject: true, updateMetadata: false })
      for (const [, obj] of doc.context.enumerateIndirectObjects()) inspect(obj)
      if (!doc.getPageCount() || doc.getPageCount() > 25) throw Error()
      const copy = await PDFDocument.create()
      for (const page of await copy.copyPages(doc, doc.getPageIndices())) {
        page.node.delete(PDFName.of('Annots'))
        copy.addPage(page)
      }
      content = Buffer.from(await copy.save())
    } else {
      const photo = sharp(data, { limitInputPixels: 8000000, failOn: 'warning' })
      const meta = await photo.metadata()
      if (meta.format !== mime.slice(6) || (meta.pages ?? 1) > 1) throw Error()
      content = await photo.rotate().toBuffer()
    }
  } catch {
    requireThat(false, 415, 'ตรวจรูปแบบไฟล์ไม่ผ่าน')
  }
  requireThat(content.length <= limit, 413, 'ไฟล์เกิน 400 KiB')
  return { mime, content }
}
