CREATE TABLE export_item (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id BIGINT UNSIGNED NOT NULL,
  UNIQUE(school_id,id),
  FOREIGN KEY(school_id) REFERENCES school(id),
  run_id BIGINT UNSIGNED NOT NULL,
  batch_id BIGINT UNSIGNED NOT NULL,
  result_id BIGINT UNSIGNED NOT NULL,
  item_code VARCHAR(64) NOT NULL,
  score VARCHAR(32) NOT NULL,
  status ENUM('PENDING','ACCEPTED','UNKNOWN','REJECTED') NOT NULL DEFAULT 'PENDING',
  receipt VARCHAR(255),
  UNIQUE(result_id,item_code),
  FOREIGN KEY(school_id,run_id) REFERENCES unit_run(school_id,id),
  FOREIGN KEY(school_id,batch_id) REFERENCES export_batch(school_id,id),
  FOREIGN KEY(school_id,result_id) REFERENCES result_version(school_id,id)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_520_ci;
