CREATE TABLE export_batch (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id BIGINT UNSIGNED NOT NULL,
  UNIQUE(school_id,id),
  FOREIGN KEY(school_id) REFERENCES school(id),
  run_id BIGINT UNSIGNED NOT NULL,
  teacher_id BIGINT UNSIGNED NOT NULL,
  request_key VARCHAR(80) NOT NULL,
  digest BINARY(32) NOT NULL,
  mapping JSON NOT NULL,
  csv MEDIUMTEXT NOT NULL,
  created_at DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE(teacher_id,request_key),
  FOREIGN KEY(school_id,run_id) REFERENCES unit_run(school_id,id),
  FOREIGN KEY(school_id,teacher_id) REFERENCES school_member(school_id,id)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_520_ci;
