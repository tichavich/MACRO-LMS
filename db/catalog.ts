import { listing, type Listing } from '../src/lib/catalog.ts'
import { change, rows, type DB } from '../src/lib/server/db.ts'
const examples: Listing[] = [
  {
    title: 'คณิตศาสตร์ในชีวิตประจำวัน',
    grade: 'ม.1',
    subject: 'คณิตศาสตร์',
    instructor: 'ครูณิชา',
    hours: 12,
    cover: 'math',
    featured: true,
    summary: 'ใช้คณิตศาสตร์แก้ปัญหาใกล้ตัว ตั้งแต่แบ่งพิซซ่าให้เพื่อน ปรับสูตรอาหารสำหรับครอบครัว ไปจนถึงวางแผนใช้เงินค่าขนม',
    goals: [
      'อธิบายความสัมพันธ์ระหว่างเศษส่วนและสัดส่วน',
      'เลือกวิธีคำนวณและอธิบายเหตุผลจากสถานการณ์จริง',
      'สร้างตารางปรับสูตรอาหารตามจำนวนคน',
    ],
    units: [
      'จำนวนและการประมาณค่า',
      'การวัดปริมาณรอบตัว',
      'เศษส่วนและการแบ่งอย่างเท่าเทียม',
      'อัตราส่วนในสูตรอาหาร',
      'ร้อยละและการเลือกซื้อสินค้า',
      'โครงงานวางแผนมื้ออาหาร',
    ],
    assessment: 'ตรวจตารางปรับสูตรและเหตุผลประกอบ 60% ประเมินบันทึกผลการทดลองใช้จริง 40%',
  },
  {
    title: 'เปิดโลกดาราศาสตร์',
    grade: 'ม.2',
    subject: 'วิทยาศาสตร์',
    instructor: 'ครูธนภัทร',
    hours: 10,
    cover: 'space',
    featured: true,
    summary: 'สำรวจท้องฟ้ายามค่ำคืน ทำความรู้จักเพื่อนบ้านในระบบสุริยะ และใช้แบบจำลองอธิบายสิ่งที่เห็นจากโลก',
    goals: ['ระบุตำแหน่งดาวเด่นบนแผนที่ดาว', 'อธิบายการเกิดข้างขึ้นข้างแรมจากแบบจำลอง'],
    units: ['ทิศและท้องฟ้า', 'โลกกับดวงจันทร์', 'ระบบสุริยะ', 'ดาวฤกษ์และกลุ่มดาว', 'บันทึกนักดูดาว'],
    assessment: 'แผนที่ดาว 30% แบบจำลอง 40% และสมุดบันทึกการสังเกต 30%',
  },
  {
    title: 'สิ่งมีชีวิตและระบบนิเวศ',
    grade: 'ม.3',
    subject: 'วิทยาศาสตร์',
    instructor: 'ครูพิมพ์ชนก',
    hours: 8,
    cover: 'plant',
    featured: true,
    summary: 'ออกสำรวจพื้นที่สีเขียวในโรงเรียน สังเกตสิ่งมีชีวิต และเชื่อมโยงความสัมพันธ์ระหว่างพืช สัตว์ และสิ่งแวดล้อม',
    goals: ['จำแนกบทบาทของสิ่งมีชีวิตในระบบนิเวศ', 'สร้างแผนภาพสายใยอาหารจากข้อมูลที่สำรวจ'],
    units: ['สำรวจถิ่นอาศัย', 'ผู้ผลิตและผู้บริโภค', 'สายใยอาหาร', 'ออกแบบสวนเพื่อความหลากหลาย'],
    assessment: 'บันทึกภาคสนาม 40% แผนภาพสายใยอาหาร 30% และข้อเสนอพัฒนาพื้นที่ 30%',
  },
  {
    title: 'ภาษาอังกฤษเพื่อการสื่อสาร',
    grade: 'ม.1',
    subject: 'ภาษาต่างประเทศ',
    instructor: 'ครูมินตรา',
    hours: 8,
    cover: 'language',
    featured: false,
    summary: 'ฝึกถามและตอบภาษาอังกฤษในชีวิตประจำวันผ่านบทบาทสมมติ ตั้งแต่การแนะนำตัวไปจนถึงการบอกทาง',
    goals: ['สนทนาสั้น ๆ ได้ตามสถานการณ์', 'เลือกใช้คำสุภาพในการขอความช่วยเหลือ'],
    units: ['การทักทาย', 'เพื่อนใหม่', 'ร้านอาหาร', 'การเดินทาง'],
    assessment: 'บทสนทนา 60% และการนำเสนอ 40%',
  },
  {
    title: 'วาดเส้น เล่นสี เล่าเรื่อง',
    grade: 'ม.2',
    subject: 'ศิลปะ',
    instructor: 'ครูปาล์ม',
    hours: 6,
    cover: 'art',
    featured: false,
    summary: 'เปลี่ยนเรื่องใกล้ตัวเป็นภาพประกอบด้วยเส้น รูปทรง และคู่สีที่สื่ออารมณ์',
    goals: ['ใช้เส้นและสีสื่อความรู้สึก', 'เล่าเรื่องด้วยภาพต่อเนื่อง'],
    units: ['เส้นและรูปทรง', 'สีและอารมณ์', 'สมุดภาพเรื่องสั้น'],
    assessment: 'แบบฝึก 30% และผลงานสมุดภาพพร้อมคำอธิบาย 70%',
  },
  {
    title: 'คิดเป็นขั้นตอนด้วยโค้ด',
    grade: 'ม.3',
    subject: 'เทคโนโลยี',
    instructor: 'ครูธนภัทร',
    hours: 10,
    cover: 'code',
    featured: false,
    summary: 'เรียนรู้การแบ่งปัญหาเป็นส่วนย่อย ทดลองเขียนโปรแกรม และตรวจผลลัพธ์ด้วยโจทย์จากชีวิตประจำวัน',
    goals: ['เขียนขั้นตอนแก้ปัญหา', 'ทดสอบโปรแกรมตามเงื่อนไขที่กำหนด'],
    units: ['ลำดับคำสั่ง', 'ตัวแปร', 'เงื่อนไข', 'การวนซ้ำ', 'โครงงานโปรแกรมจิ๋ว'],
    assessment: 'แบบฝึกเขียนโปรแกรม 50% และโครงงาน 50%',
  },
]
export async function seedCatalog(c: DB, code: string) {
  const [teacher] = await rows(
    c,
    `SELECT m.school_id,m.id FROM school_member m JOIN school s ON s.id=m.school_id JOIN user_account u ON u.id=m.user_id WHERE s.code=? AND m.role='TEACHER' AND u.login=?`,
    [code, code + '.teacher'],
  )
  if (!teacher) throw Error('Demo teacher missing')
  for (const item of [...examples].reverse()) {
    const snapshot = JSON.stringify(listing.parse(item))
    await change(
      c,
      `INSERT INTO course_listing(school_id,owner_id,demo_key,draft,published,published_at) VALUES (?,?,?,?,?,UTC_TIMESTAMP(3)) ON DUPLICATE KEY UPDATE id=id`,
      [teacher.school_id, teacher.id, item.cover, snapshot, snapshot],
    )
  }
}
