# MACRO LMS

ห้องเรียนคณิตศาสตร์ภาษาไทยสำหรับหน่วยเศษส่วน อ่าน [ขอบเขต](docs/development-plan.md) และ [ผลทดสอบ](docs/progress.md) ก่อนทดลอง ห้ามใช้ข้อมูลเด็กจริงในระบบพัฒนา

## เริ่มต้น

ใช้ Node.js 24 รุ่นล่าสุดและ MariaDB 10.6 หรือ 11.4 สร้างฐาน macrodev และ macrotest แยกกันด้วย CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_520_ci ให้สิทธิ์เฉพาะสองฐานแก่บัญชีสำหรับพัฒนา ตั้งค่า .env จาก .env.example โดยไม่เก็บรหัสผ่านใน Git

```sh
npm ci
npm run db:migrate
npm run dev
# แยก terminal
npm run worker:dev
```

สำหรับการจำลอง production ให้ใช้ npm run build แล้วกำหนด ORIGIN ให้ตรงกับ URL ที่ผู้ใช้เปิดก่อน npm start (ค่าเริ่มต้นฟังที่ 127.0.0.1 พอร์ต 3000) เริ่ม worker แยกด้วย npm run worker:start ใช้ HTTPS เมื่อให้บริการภายนอก ตรวจ /health/live และ /health/ready หลังอัปเกรด

## การทดสอบ

ติดตั้ง Chromium ด้วย npx playwright install chromium หรือกำหนด CHROMIUM_PATH แล้วใช้ npm run verify สำหรับฐานทดสอบบนเครื่อง หรือใช้ Docker สร้างฐานชั่วคราวด้วย bash tests/database.sh 11.4 npm run verify เปลี่ยนเป็น 10.6 เพื่อตรวจอีกรุ่น ชุดทดสอบไม่ล้างฐานที่มีอยู่

ใช้ migration เลขถัดไป หนึ่งคำสั่งต่อไฟล์ และปรับชื่อรุ่นที่ตรวจใน ready สำรองก่อนอัปเกรด หาก DDL หยุดกลางทางให้ตรวจตารางกับ schema_migration ก่อนรันซ้ำ

## บัญชีฝึก

ตั้ง DEMO_PASSWORD ในสภาพแวดล้อมส่วนตัวอย่างน้อย 12 ตัวอักษร แล้วใช้ NODE_ENV=development ENABLE_DEMO_SEED=true npm run db:seed:demo เพียงครั้งเดียวบน macrodev ชื่อผู้ใช้ DEMO.teacher, DEMO.admin, DEMO.registrar, DEMO.assistant, DEMO.parent, DEMO.0001 ถึง DEMO.0006 เปลี่ยน DEMO เป็น OTHER เพื่อทดสอบขอบเขตโรงเรียน ระบบไม่เขียนทับข้อมูลโรงเรียนที่มีอยู่

CSV ใช้ UTF-8 และเก็บรหัสนักเรียนเป็นข้อความ ตัวอย่างนำเข้าแล้วให้ผู้ดูแลออกรหัสเชิญจากรายชื่อ รหัสใช้ได้ครั้งเดียวภายใน 30 นาที

```csv
school_code,term_code,offering_code,class_code,student_code,display_name,enrollment_status
DEMO,2569-1,MATH101,M1-2,0007,นักเรียนเจ็ด,ACTIVE
```

## การตรวจนำร่อง

ใช้ bash tests/database.sh 11.4 bash tests/pilot.sh หรือแทน 11.4 ด้วย 10.6 เพื่อทดสอบตั้งแต่ฐานเปล่า เรียนด้วยข้อมูลสมมติ ส่งออก และตรวจการกู้ฐานใหม่ใน container ที่ปิดเครือข่าย การซ้อมนี้ใช้เฉพาะฐานทดสอบชั่วคราว ทั้งสอง container จะหยุดเมื่อจบ ตรวจจำนวนชิ้นงาน ผลรับรอง รุ่นหน่วย ไฟล์ รายการส่งออก และ SHA-256 ของ dump ที่จัดลำดับเหมือนกัน

ตั้งวันหยุดหรือวันระบบหยุดให้บริการในตาราง school_closure รายโรงเรียนก่อนวันดังกล่าว วันเสาร์อาทิตย์ไม่นับ worker ใช้เขตเวลาของโรงเรียน บันทึกเฉพาะวันที่ตรวจพบว่าผู้เรียนลงมือทำได้จริง ไม่มีการเดาวันที่ worker ไม่ได้ทำงาน ครูเปิดห้องของฉันเพื่อดูการแจ้งเตือน ไม่มีการส่งข้อความภายนอก

- [โครงสร้างและข้อจำกัด](docs/architecture.md)
- [สิทธิ์ตามบทบาท](docs/permission-matrix.md)
- [ขั้นตอนตรวจรับสำหรับโรงเรียน](docs/testing/acceptance-tests.md)

การเชื่อมต่อสดใช้ WebSocket เส้นทาง /live/{run} ใน Vite และ Node ต้องส่งต่อ upgrade ที่ reverse proxy และตั้ง ORIGIN ให้ตรงกับต้นทางภายนอก HTTP ใช้งานได้เมื่อเชื่อมต่อสดไม่ได้ ดู [สัญญา API](docs/openapi.yaml)

คำสั่งเฉพาะส่วนใช้ npm run test:unit, npm run test:integration, npm run test:contract และ npm run test:a11y สองคำสั่งท้ายใช้ผล build ล่าสุด การตรวจผ่าน API และการตรวจคำขอพร้อมกันรวมอยู่ใน npm run test:e2e
