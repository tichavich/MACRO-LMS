CREATE TABLE learning_event (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id BIGINT UNSIGNED NOT NULL,
  UNIQUE(school_id,id),
  FOREIGN KEY(school_id) REFERENCES school(id),
  run_id BIGINT UNSIGNED NOT NULL,
  member_id BIGINT UNSIGNED NOT NULL,
  event_key VARCHAR(80) NOT NULL,
  action VARCHAR(40) NOT NULL,
  digest BINARY(32) NOT NULL,
  result JSON NOT NULL,
  created_at DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE(run_id,member_id,event_key),
  FOREIGN KEY(school_id,run_id) REFERENCES unit_run(school_id,id),
  FOREIGN KEY(school_id,member_id) REFERENCES school_member(school_id,id)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_520_ci;
