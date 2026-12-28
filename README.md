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
