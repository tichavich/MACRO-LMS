// Read metadata only from an isolated test database after migrations.
import { pool, ready, withDB, rows } from '../src/lib/server/db.ts'
import { writeFile } from 'node:fs/promises'
const areas = [
  [
    'บัญชีและสิทธิ์เข้าใช้',
    'school user_account school_member session invite school_consent login_attempt audit_event',
  ],
  [
    'การจัดห้องและทะเบียน',
    'academic_item course_class class_member guardian_link import_batch school_closure',
  ],
  [
    'หน่วยเรียนและหลักฐาน',
    'unit_version course_listing unit_run run_enrollment question_bank quiz_attempt quiz_decision learning_event file_object artifact_version',
  ],
  ['ผลการเรียนและการส่งออก', 'result_version export_batch export_item'],
  [
    'การติดตามและดูแลระบบ',
    'study_day teacher_alert worker_cycle worker_job retention_policy schema_migration',
  ],
]
const poolDB = pool(process.env, true)
try {
  await withDB(poolDB, async (c) => {
    await ready(c)
    const columns = await rows(
      c,
      `SELECT TABLE_NAME t,COLUMN_NAME col,COLUMN_TYPE kind,IS_NULLABLE nullable,COLUMN_KEY k
 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() ORDER BY TABLE_NAME,ORDINAL_POSITION`,
    )
    const keys = await rows(
      c,
      `SELECT TABLE_NAME t,REFERENCED_TABLE_NAME parent,
 GROUP_CONCAT(COLUMN_NAME ORDER BY ORDINAL_POSITION) cols,
 GROUP_CONCAT(REFERENCED_COLUMN_NAME ORDER BY ORDINAL_POSITION) dest
 FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND REFERENCED_TABLE_NAME IS NOT NULL
 GROUP BY TABLE_NAME,CONSTRAINT_NAME,REFERENCED_TABLE_NAME ORDER BY t,cols,parent`,
    )
    const unique = await rows(
      c,
      `SELECT TABLE_NAME t,GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) cols
 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND NON_UNIQUE=0 GROUP BY TABLE_NAME,INDEX_NAME`,
    )
    const names = areas.flatMap(([, tables]) => tables.split(' '))
    if (
      names.length !== new Set(names).size ||
      names.some((n) => !columns.some((x) => x.t === n)) ||
      columns.some((x) => !names.includes(x.t))
    )
      throw Error('Check schema coverage')
    const out = [
      '# แผนภาพและพจนานุกรมข้อมูล • P15',
      '',
      `MariaDB · รุ่นฐาน 038 · ${names.length} ตาราง · ${columns.length} คอลัมน์ · ${keys.length} ความสัมพันธ์`,
      '',
      'ตารางแม่อยู่ต้นความสัมพันธ์ สัญลักษณ์ || หมายถึงหนึ่ง o| หมายถึงศูนย์หรือหนึ่ง และ o{ หมายถึงศูนย์หรือหลายรายการ แต่ละกลุ่มแสดงความสัมพันธ์ของคีย์ต่างประเทศในกลุ่มนั้น ตารางข้ามกลุ่มจึงปรากฏซ้ำได้ PK คือคีย์หลัก เครื่องหมาย ? หมายถึงยอมรับ NULL เส้นทึบใช้เมื่อคีย์ต่างประเทศเป็นส่วนหนึ่งของคีย์หลัก',
      '',
      'ตรวจข้อจำกัดเพิ่มเติมใน db/migrations และ docs/permission-matrix.md สิทธิ์รายห้อง การเลือกบทบาท และลำดับขั้นเรียนตรวจที่แอปพลิเคชัน ห้ามนำข้อมูลจริงหรือกุญแจจากฐานมาใส่คู่มือ',
      '',
    ]
    for (const [title, tables] of areas) {
      const group = tables.split(' ')
      out.push('## ' + title, '', '```mermaid', 'erDiagram')
      for (const t of group) out.push('  ' + t)
      for (const x of keys.filter((k) => group.includes(k.t))) {
        const fk = x.cols.split(',')
        const optional = columns.some(
          (col) => col.t === x.t && col.nullable === 'YES' && fk.includes(col.col),
        )
        const one = unique.some(
          (idx) => idx.t === x.t && idx.cols.split(',').every((col) => fk.includes(col)),
        )
        const identifying = fk.every((col) =>
          columns.some((y) => y.t === x.t && y.col === col && y.k === 'PRI'),
        )
        out.push(
          '  ' +
            x.parent +
            ' ' +
            (optional ? '|o' : '||') +
            (identifying ? '--' : '..') +
            (one ? 'o|' : 'o{') +
            ' ' +
            x.t +
            ' : "' +
            x.cols +
            '"',
        )
      }
      out.push('```', '')
      for (const t of group) {
        out.push('### ' + t, '', '| คอลัมน์ | ชนิด | คีย์หลัก |', '|---|---|---|')
        for (const x of columns.filter((x) => x.t === t))
          out.push(
            '| ' +
              x.col +
              ' | `' +
              x.kind +
              '`' +
              (x.nullable === 'YES' ? ' ?' : '') +
              ' | ' +
              (x.k === 'PRI' ? 'PK' : '') +
              ' |',
          )
        out.push('')
        for (const x of keys.filter((k) => k.t === t))
          out.push('- `' + x.cols + '` → `' + x.parent + '(' + x.dest + ')`')
        if (out.at(-1)) out.push('')
      }
    }
    await writeFile('docs/schema.md', out.join('\n').trimEnd() + '\n')
    console.log(out[2])
  })
} finally {
  await poolDB.end()
}
