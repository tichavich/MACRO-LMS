CREATE TABLE file_object (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id BIGINT UNSIGNED NOT NULL,
  UNIQUE(school_id,id),
  FOREIGN KEY(school_id) REFERENCES school(id),
  run_id BIGINT UNSIGNED NOT NULL,
  member_id BIGINT UNSIGNED NOT NULL,
  mime VARCHAR(64) NOT NULL,
  content MEDIUMBLOB NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(school_id,run_id) REFERENCES unit_run(school_id,id),
  FOREIGN KEY(school_id,member_id) REFERENCES school_member(school_id,id)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_520_ci;
