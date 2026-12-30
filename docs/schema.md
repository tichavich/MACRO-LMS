# แผนภาพและพจนานุกรมข้อมูล • P15

MariaDB · รุ่นฐาน 038 · 33 ตาราง · 230 คอลัมน์ · 67 ความสัมพันธ์

ตารางแม่อยู่ต้นความสัมพันธ์ สัญลักษณ์ || หมายถึงหนึ่ง o| หมายถึงศูนย์หรือหนึ่ง และ o{ หมายถึงศูนย์หรือหลายรายการ แต่ละกลุ่มแสดงความสัมพันธ์ของคีย์ต่างประเทศในกลุ่มนั้น ตารางข้ามกลุ่มจึงปรากฏซ้ำได้ PK คือคีย์หลัก เครื่องหมาย ? หมายถึงยอมรับ NULL เส้นทึบใช้เมื่อคีย์ต่างประเทศเป็นส่วนหนึ่งของคีย์หลัก

ตรวจข้อจำกัดเพิ่มเติมใน db/migrations และ docs/permission-matrix.md สิทธิ์รายห้อง การเลือกบทบาท และลำดับขั้นเรียนตรวจที่แอปพลิเคชัน ห้ามนำข้อมูลจริงหรือกุญแจจากฐานมาใส่คู่มือ

## บัญชีและสิทธิ์เข้าใช้

```mermaid
erDiagram
  school
  user_account
  school_member
  session
  invite
  school_consent
  login_attempt
  audit_event
  school ||..o{ audit_event : "school_id"
  school_member ||..o{ audit_event : "school_id,member_id"
  school ||..o{ invite : "school_id"
  school_member ||..o{ invite : "school_id,member_id"
  school_member ||--o| school_consent : "source_id"
  school ||..o{ school_consent : "target_id"
  school ||..o{ school_member : "school_id"
  user_account ||..o{ school_member : "user_id"
  school_member ||..o{ session : "member_id"
  user_account ||..o{ session : "user_id"
```

### school

| คอลัมน์ | ชนิด | คีย์หลัก |
|---|---|---|
| id | `bigint(20) unsigned` | PK |
| code | `varchar(64)` |  |
| name | `varchar(160)` |  |
| timezone | `varchar(64)` |  |
| revision | `int(10) unsigned` |  |

### user_account

| คอลัมน์ | ชนิด | คีย์หลัก |
|---|---|---|
| id | `bigint(20) unsigned` | PK |
| login | `varchar(191)` |  |
| password_hash | `varbinary(255)` ? |  |
| status | `enum('INVITED','ACTIVE','SUSPENDED','ARCHIVED')` |  |
| created_at | `datetime(3)` ? |  |

### school_member

| คอลัมน์ | ชนิด | คีย์หลัก |
|---|---|---|
| id | `bigint(20) unsigned` | PK |
| school_id | `bigint(20) unsigned` |  |
| user_id | `bigint(20) unsigned` |  |
| display_name | `varchar(150)` |  |
| role | `enum('ADMIN','REGISTRAR','TEACHER','STUDENT','GUARDIAN')` |  |
| student_code | `varchar(64)` ? |  |
| active | `tinyint(1)` |  |

- `school_id` → `school(id)`
- `user_id` → `user_account(id)`

### session

| คอลัมน์ | ชนิด | คีย์หลัก |
|---|---|---|
| id | `bigint(20) unsigned` | PK |
| user_id | `bigint(20) unsigned` |  |
| token_hash | `binary(32)` |  |
| expires_at | `datetime(3)` |  |
| revoked_at | `datetime(3)` ? |  |
| created_at | `datetime(3)` ? |  |
| member_id | `bigint(20) unsigned` |  |

- `member_id` → `school_member(id)`
- `user_id` → `user_account(id)`

### invite

| คอลัมน์ | ชนิด | คีย์หลัก |
|---|---|---|
| id | `bigint(20) unsigned` | PK |
| school_id | `bigint(20) unsigned` |  |
| member_id | `bigint(20) unsigned` |  |
| digest | `binary(32)` |  |
| expires_at | `datetime` |  |
| used_at | `datetime` ? |  |

- `school_id` → `school(id)`
- `school_id,member_id` → `school_member(school_id,id)`

### school_consent

| คอลัมน์ | ชนิด | คีย์หลัก |
|---|---|---|
| source_id | `bigint(20) unsigned` | PK |
| target_id | `bigint(20) unsigned` |  |
| role | `enum('TEACHER','REGISTRAR','GUARDIAN','ADMIN')` |  |
| digest | `binary(32)` |  |
| expires_at | `datetime` |  |

- `source_id` → `school_member(id)`
- `target_id` → `school(id)`

### login_attempt

| คอลัมน์ | ชนิด | คีย์หลัก |
|---|---|---|
| id | `bigint(20) unsigned` | PK |
| login_hash | `binary(32)` |  |
| created_at | `datetime` ? |  |

### audit_event

| คอลัมน์ | ชนิด | คีย์หลัก |
|---|---|---|
| id | `bigint(20) unsigned` | PK |
| school_id | `bigint(20) unsigned` |  |
| member_id | `bigint(20) unsigned` |  |
| action | `varchar(64)` |  |
| object_key | `varchar(128)` |  |
| created_at | `datetime(3)` ? |  |

- `school_id` → `school(id)`
- `school_id,member_id` → `school_member(school_id,id)`

## การจัดห้องและทะเบียน

```mermaid
erDiagram
  academic_item
  course_class
  class_member
  guardian_link
  import_batch
  school_closure
  school ||--o{ academic_item : "school_id"
  school ||..o{ class_member : "school_id"
  course_class ||..o{ class_member : "school_id,class_id"
  school_member ||..o{ class_member : "school_id,member_id"
  school ||..o{ course_class : "school_id"
  school ||..o{ guardian_link : "school_id"
  school_member ||..o{ guardian_link : "school_id,guardian_id"
  school_member ||..o{ guardian_link : "school_id,student_id"
  school ||..o{ import_batch : "school_id"
  school_member ||..o{ import_batch : "school_id,member_id"
  school ||..o{ school_closure : "school_id"
```

### academic_item

| คอลัมน์ | ชนิด | คีย์หลัก |
|---|---|---|
| school_id | `bigint(20) unsigned` | PK |
| kind | `enum('TERM','SUBJECT')` | PK |
| code | `varchar(64)` | PK |
| name | `varchar(150)` |  |
| school_year | `smallint(5) unsigned` ? |  |

- `school_id` → `school(id)`

### course_class

| คอลัมน์ | ชนิด | คีย์หลัก |
|---|---|---|
| id | `bigint(20) unsigned` | PK |
| school_id | `bigint(20) unsigned` |  |
| term_code | `varchar(64)` |  |
| offering_code | `varchar(64)` |  |
| class_code | `varchar(64)` |  |

- `school_id` → `school(id)`

### class_member

| คอลัมน์ | ชนิด | คีย์หลัก |
|---|---|---|
| id | `bigint(20) unsigned` | PK |
| school_id | `bigint(20) unsigned` |  |
| class_id | `bigint(20) unsigned` |  |
| member_id | `bigint(20) unsigned` |  |
| can_confirm | `tinyint(1)` |  |
| can_export | `tinyint(1)` |  |
| active | `tinyint(1)` |  |
| is_lead | `tinyint(1)` |  |
| lead_class | `bigint(20) unsigned` ? |  |

- `school_id` → `school(id)`
- `school_id,class_id` → `course_class(school_id,id)`
- `school_id,member_id` → `school_member(school_id,id)`

### guardian_link

| คอลัมน์ | ชนิด | คีย์หลัก |
|---|---|---|
| id | `bigint(20) unsigned` | PK |
| school_id | `bigint(20) unsigned` |  |
| guardian_id | `bigint(20) unsigned` |  |
| student_id | `bigint(20) unsigned` |  |
| active | `tinyint(1)` |  |

- `school_id` → `school(id)`
- `school_id,guardian_id` → `school_member(school_id,id)`
- `school_id,student_id` → `school_member(school_id,id)`

### import_batch

| คอลัมน์ | ชนิด | คีย์หลัก |
|---|---|---|
| id | `bigint(20) unsigned` | PK |
| school_id | `bigint(20) unsigned` |  |
| member_id | `bigint(20) unsigned` |  |
| revision | `int(11)` |  |
| snapshot | `longtext` |  |
| confirmed | `tinyint(1)` |  |
| created_at | `datetime(3)` |  |
| cleared_at | `datetime(3)` ? |  |

- `school_id` → `school(id)`
- `school_id,member_id` → `school_member(school_id,id)`

### school_closure

| คอลัมน์ | ชนิด | คีย์หลัก |
|---|---|---|
| id | `bigint(20) unsigned` | PK |
| school_id | `bigint(20) unsigned` |  |
| day_off | `date` |  |
| reason | `varchar(150)` |  |

- `school_id` → `school(id)`

## หน่วยเรียนและหลักฐาน

```mermaid
erDiagram
  unit_version
  course_listing
  unit_run
  run_enrollment
  question_bank
  quiz_attempt
  quiz_decision
  learning_event
  file_object
  artifact_version
  school ||..o{ artifact_version : "school_id"
  file_object |o..o{ artifact_version : "school_id,file_id"
  school_member ||..o{ artifact_version : "school_id,member_id"
  artifact_version |o..o{ artifact_version : "school_id,parent_id"
  unit_run ||..o{ artifact_version : "school_id,run_id"
  school_member ||..o{ course_listing : "school_id,owner_id"
  school ||..o{ file_object : "school_id"
  school_member ||..o{ file_object : "school_id,member_id"
  unit_run ||..o{ file_object : "school_id,run_id"
  school ||..o{ learning_event : "school_id"
  school_member ||..o{ learning_event : "school_id,member_id"
  unit_run ||..o{ learning_event : "school_id,run_id"
  school_member ||..o{ question_bank : "school_id,author_id"
  run_enrollment ||..o| quiz_attempt : "school_id,enrollment_id"
  school_member ||..o{ quiz_decision : "school_id,actor_id"
  run_enrollment ||..o{ quiz_decision : "school_id,enrollment_id"
  school ||..o{ run_enrollment : "school_id"
  school_member ||..o{ run_enrollment : "school_id,member_id"
  unit_run ||..o{ run_enrollment : "school_id,run_id"
  school ||..o{ unit_run : "school_id"
  course_class ||..o{ unit_run : "school_id,class_id"
  unit_version ||..o{ unit_run : "school_id,version_id"
  school ||..o{ unit_version : "school_id"
  school_member ||..o{ unit_version : "school_id,author_id"
  unit_version |o..o| unit_version : "school_id,parent_id"
```

### unit_version

| คอลัมน์ | ชนิด | คีย์หลัก |
|---|---|---|
| id | `bigint(20) unsigned` | PK |
| school_id | `bigint(20) unsigned` |  |
| author_id | `bigint(20) unsigned` |  |
| parent_id | `bigint(20) unsigned` ? |  |
| design | `longtext` |  |
| created_at | `datetime(3)` ? |  |

- `school_id` → `school(id)`
- `school_id,author_id` → `school_member(school_id,id)`
- `school_id,parent_id` → `unit_version(school_id,id)`

### course_listing

| คอลัมน์ | ชนิด | คีย์หลัก |
|---|---|---|
| id | `bigint(20) unsigned` | PK |
| school_id | `bigint(20) unsigned` |  |
| owner_id | `bigint(20) unsigned` |  |
| draft | `longtext` |  |
| published | `longtext` ? |  |
| published_at | `datetime(3)` ? |  |
| revision | `int(10) unsigned` |  |
| demo_key | `varchar(32)` ? |  |

- `school_id,owner_id` → `school_member(school_id,id)`

### unit_run

| คอลัมน์ | ชนิด | คีย์หลัก |
|---|---|---|
| id | `bigint(20) unsigned` | PK |
| school_id | `bigint(20) unsigned` |  |
| version_id | `bigint(20) unsigned` |  |
| class_id | `bigint(20) unsigned` |  |
| due | `date` |  |
| revision | `int(10) unsigned` |  |
| state | `longtext` ? |  |

- `school_id` → `school(id)`
- `school_id,class_id` → `course_class(school_id,id)`
- `school_id,version_id` → `unit_version(school_id,id)`

### run_enrollment

| คอลัมน์ | ชนิด | คีย์หลัก |
|---|---|---|
| id | `bigint(20) unsigned` | PK |
| school_id | `bigint(20) unsigned` |  |
| run_id | `bigint(20) unsigned` |  |
| member_id | `bigint(20) unsigned` |  |
| draft_key | `binary(32)` ? |  |

- `school_id` → `school(id)`
- `school_id,member_id` → `school_member(school_id,id)`
- `school_id,run_id` → `unit_run(school_id,id)`

### question_bank

| คอลัมน์ | ชนิด | คีย์หลัก |
|---|---|---|
| id | `bigint(20) unsigned` | PK |
| school_id | `bigint(20) unsigned` |  |
| author_id | `bigint(20) unsigned` |  |
| question | `longtext` |  |
| fingerprint | `binary(32)` |  |
| archived | `tinyint(1)` |  |

- `school_id,author_id` → `school_member(school_id,id)`

### quiz_attempt

| คอลัมน์ | ชนิด | คีย์หลัก |
|---|---|---|
| enrollment_id | `bigint(20) unsigned` | PK |
| school_id | `bigint(20) unsigned` |  |
| started_ms | `bigint(20) unsigned` |  |
| ends_ms | `bigint(20) unsigned` |  |
| closed_ms | `bigint(20) unsigned` ? |  |
| revision | `int(10) unsigned` |  |
| responses | `longtext` |  |
| grading | `longtext` ? |  |
| released_ms | `bigint(20) unsigned` ? |  |
| question_order | `longtext` ? |  |

- `school_id,enrollment_id` → `run_enrollment(school_id,id)`

### quiz_decision

| คอลัมน์ | ชนิด | คีย์หลัก |
|---|---|---|
| id | `bigint(20) unsigned` | PK |
| school_id | `bigint(20) unsigned` |  |
| enrollment_id | `bigint(20) unsigned` |  |
| actor_id | `bigint(20) unsigned` |  |
| round_no | `int(10) unsigned` |  |
| kind | `enum('incident','resolve','grant','cancel','retake')` |  |
| reason | `varchar(1000)` |  |
| at_ms | `bigint(20) unsigned` |  |
| previous_attempt | `longtext` ? |  |

- `school_id,actor_id` → `school_member(school_id,id)`
- `school_id,enrollment_id` → `run_enrollment(school_id,id)`

### learning_event

| คอลัมน์ | ชนิด | คีย์หลัก |
|---|---|---|
| id | `bigint(20) unsigned` | PK |
| school_id | `bigint(20) unsigned` |  |
| run_id | `bigint(20) unsigned` |  |
| member_id | `bigint(20) unsigned` |  |
| event_key | `varchar(80)` |  |
| action | `varchar(40)` |  |
| digest | `binary(32)` |  |
| result | `longtext` |  |
| created_at | `datetime(3)` ? |  |

- `school_id` → `school(id)`
- `school_id,member_id` → `school_member(school_id,id)`
- `school_id,run_id` → `unit_run(school_id,id)`

### file_object

| คอลัมน์ | ชนิด | คีย์หลัก |
|---|---|---|
| id | `bigint(20) unsigned` | PK |
| school_id | `bigint(20) unsigned` |  |
| run_id | `bigint(20) unsigned` |  |
| member_id | `bigint(20) unsigned` |  |
| mime | `varchar(64)` |  |
| content | `mediumblob` |  |
| created_at | `datetime` ? |  |

- `school_id` → `school(id)`
- `school_id,member_id` → `school_member(school_id,id)`
- `school_id,run_id` → `unit_run(school_id,id)`

### artifact_version

| คอลัมน์ | ชนิด | คีย์หลัก |
|---|---|---|
| id | `bigint(20) unsigned` | PK |
| school_id | `bigint(20) unsigned` |  |
| run_id | `bigint(20) unsigned` |  |
| member_id | `bigint(20) unsigned` |  |
| owner_key | `varchar(80)` |  |
| parent_id | `bigint(20) unsigned` ? |  |
| file_id | `bigint(20) unsigned` ? |  |
| body | `text` |  |
| summary | `text` |  |
| sources | `text` |  |
| status | `enum('DRAFT','SUBMITTED','REVISED')` |  |
| reason | `text` ? |  |
| created_at | `datetime(3)` ? |  |

- `school_id` → `school(id)`
- `school_id,file_id` → `file_object(school_id,id)`
- `school_id,member_id` → `school_member(school_id,id)`
- `school_id,parent_id` → `artifact_version(school_id,id)`
- `school_id,run_id` → `unit_run(school_id,id)`

## ผลการเรียนและการส่งออก

```mermaid
erDiagram
  result_version
  export_batch
  export_item
  school ||..o{ export_batch : "school_id"
  unit_run ||..o{ export_batch : "school_id,run_id"
  school_member ||..o{ export_batch : "school_id,teacher_id"
  school ||..o{ export_item : "school_id"
  export_batch ||..o{ export_item : "school_id,batch_id"
  result_version ||..o{ export_item : "school_id,result_id"
  unit_run ||..o{ export_item : "school_id,run_id"
  school ||..o{ result_version : "school_id"
  artifact_version ||..o{ result_version : "school_id,artifact_id"
  school_member ||..o{ result_version : "school_id,member_id"
  unit_run ||..o{ result_version : "school_id,run_id"
  school_member ||..o{ result_version : "school_id,teacher_id"
```

### result_version

| คอลัมน์ | ชนิด | คีย์หลัก |
|---|---|---|
| id | `bigint(20) unsigned` | PK |
| school_id | `bigint(20) unsigned` |  |
| run_id | `bigint(20) unsigned` |  |
| member_id | `bigint(20) unsigned` |  |
| teacher_id | `bigint(20) unsigned` |  |
| artifact_id | `bigint(20) unsigned` |  |
| version | `int(10) unsigned` |  |
| snapshot | `longtext` |  |
| reason | `varchar(1000)` ? |  |
| created_at | `datetime(3)` ? |  |

- `school_id` → `school(id)`
- `school_id,artifact_id` → `artifact_version(school_id,id)`
- `school_id,member_id` → `school_member(school_id,id)`
- `school_id,run_id` → `unit_run(school_id,id)`
- `school_id,teacher_id` → `school_member(school_id,id)`

### export_batch

| คอลัมน์ | ชนิด | คีย์หลัก |
|---|---|---|
| id | `bigint(20) unsigned` | PK |
| school_id | `bigint(20) unsigned` |  |
| run_id | `bigint(20) unsigned` |  |
| teacher_id | `bigint(20) unsigned` |  |
| request_key | `varchar(80)` |  |
| digest | `binary(32)` |  |
| mapping | `longtext` |  |
| csv | `mediumtext` |  |
| created_at | `datetime(3)` ? |  |

- `school_id` → `school(id)`
- `school_id,run_id` → `unit_run(school_id,id)`
- `school_id,teacher_id` → `school_member(school_id,id)`

### export_item

| คอลัมน์ | ชนิด | คีย์หลัก |
|---|---|---|
| id | `bigint(20) unsigned` | PK |
| school_id | `bigint(20) unsigned` |  |
| run_id | `bigint(20) unsigned` |  |
| batch_id | `bigint(20) unsigned` |  |
| result_id | `bigint(20) unsigned` |  |
| item_code | `varchar(64)` |  |
| score | `varchar(32)` |  |
| status | `enum('PENDING','ACCEPTED','UNKNOWN','REJECTED')` |  |
| receipt | `varchar(255)` ? |  |

- `school_id` → `school(id)`
- `school_id,batch_id` → `export_batch(school_id,id)`
- `school_id,result_id` → `result_version(school_id,id)`
- `school_id,run_id` → `unit_run(school_id,id)`

## การติดตามและดูแลระบบ

```mermaid
erDiagram
  study_day
  teacher_alert
  worker_cycle
  worker_job
  retention_policy
  schema_migration
  school ||--o| retention_policy : "school_id"
  school ||..o{ study_day : "school_id"
  school_member ||..o{ study_day : "school_id,member_id"
  unit_run ||..o{ study_day : "school_id,run_id"
  school ||..o{ teacher_alert : "school_id"
  school_member ||..o{ teacher_alert : "school_id,member_id"
  unit_run ||..o{ teacher_alert : "school_id,run_id"
  school ||--o| worker_cycle : "school_id"
  unit_run ||--o| worker_job : "school_id,run_id"
```

### study_day

| คอลัมน์ | ชนิด | คีย์หลัก |
|---|---|---|
| id | `bigint(20) unsigned` | PK |
| school_id | `bigint(20) unsigned` |  |
| run_id | `bigint(20) unsigned` |  |
| member_id | `bigint(20) unsigned` |  |
| phase | `varchar(8)` |  |
| study_date | `date` |  |

- `school_id` → `school(id)`
- `school_id,member_id` → `school_member(school_id,id)`
- `school_id,run_id` → `unit_run(school_id,id)`

### teacher_alert

| คอลัมน์ | ชนิด | คีย์หลัก |
|---|---|---|
| id | `bigint(20) unsigned` | PK |
| school_id | `bigint(20) unsigned` |  |
| run_id | `bigint(20) unsigned` |  |
| member_id | `bigint(20) unsigned` |  |
| phase | `varchar(8)` |  |
| created_at | `datetime` ? |  |
| resolved_at | `datetime` ? |  |

- `school_id` → `school(id)`
- `school_id,member_id` → `school_member(school_id,id)`
- `school_id,run_id` → `unit_run(school_id,id)`

### worker_cycle

| คอลัมน์ | ชนิด | คีย์หลัก |
|---|---|---|
| school_id | `bigint(20) unsigned` | PK |
| started_at | `datetime(3)` |  |
| progress_at | `datetime(3)` |  |
| finished_at | `datetime(3)` ? |  |
| succeeded_at | `datetime(3)` ? |  |
| failed_at | `datetime(3)` ? |  |
| duration_ms | `int(10) unsigned` ? |  |
| total | `int(10) unsigned` |  |
| pending | `int(10) unsigned` |  |
| failures | `int(10) unsigned` |  |
| last_error | `enum('ALERTS','CLEANUP')` ? |  |

- `school_id` → `school(id)`

### worker_job

| คอลัมน์ | ชนิด | คีย์หลัก |
|---|---|---|
| school_id | `bigint(20) unsigned` | PK |
| run_id | `bigint(20) unsigned` | PK |
| status | `enum('READY','LEASED','RETRY','DEAD')` |  |
| attempts | `tinyint(3) unsigned` |  |
| lease_token | `char(36)` ? |  |
| lease_until | `datetime(3)` ? |  |
| next_at | `datetime(3)` |  |
| succeeded_at | `datetime(3)` ? |  |
| failed_at | `datetime(3)` ? |  |
| failure | `enum('CHECK','TIMEOUT')` ? |  |

- `school_id,run_id` → `unit_run(school_id,id)`

### retention_policy

| คอลัมน์ | ชนิด | คีย์หลัก |
|---|---|---|
| school_id | `bigint(20) unsigned` | PK |
| revision | `int(10) unsigned` |  |
| access_days | `smallint(5) unsigned` |  |
| import_days | `smallint(5) unsigned` |  |
| hold | `tinyint(1)` |  |

- `school_id` → `school(id)`

### schema_migration

| คอลัมน์ | ชนิด | คีย์หลัก |
|---|---|---|
| filename | `varchar(191)` | PK |
| checksum | `binary(32)` |  |
| applied_at | `datetime(3)` ? |  |
