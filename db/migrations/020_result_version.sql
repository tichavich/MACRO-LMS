CREATE TABLE result_version (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id BIGINT UNSIGNED NOT NULL,
  UNIQUE(school_id,id),
  FOREIGN KEY(school_id) REFERENCES school(id),
  run_id BIGINT UNSIGNED NOT NULL,
  member_id BIGINT UNSIGNED NOT NULL,
  teacher_id BIGINT UNSIGNED NOT NULL,
  artifact_id BIGINT UNSIGNED NOT NULL,
  version INT UNSIGNED NOT NULL,
  snapshot JSON NOT NULL,
  reason VARCHAR(1000),
  created_at DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE(run_id,member_id,version),
  FOREIGN KEY(school_id,run_id) REFERENCES unit_run(school_id,id),
  FOREIGN KEY(school_id,member_id) REFERENCES school_member(school_id,id),
  FOREIGN KEY(school_id,teacher_id) REFERENCES school_member(school_id,id),
  FOREIGN KEY(school_id,artifact_id) REFERENCES artifact_version(school_id,id)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_520_ci;
