CREATE TABLE unit_version (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id BIGINT UNSIGNED NOT NULL,
  UNIQUE(school_id,id),
  FOREIGN KEY(school_id) REFERENCES school(id),
  author_id BIGINT UNSIGNED NOT NULL,
  parent_id BIGINT UNSIGNED,
  design JSON NOT NULL,
  created_at DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE(parent_id),
  FOREIGN KEY(school_id,parent_id) REFERENCES unit_version(school_id,id),
  FOREIGN KEY(school_id,author_id) REFERENCES school_member(school_id,id)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_520_ci;
