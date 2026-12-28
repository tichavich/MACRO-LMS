CREATE TABLE import_batch (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id BIGINT UNSIGNED NOT NULL,
  UNIQUE(school_id,id),
  FOREIGN KEY(school_id) REFERENCES school(id),
  member_id BIGINT UNSIGNED NOT NULL,
  revision INT NOT NULL,
  snapshot JSON NOT NULL,
  confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  FOREIGN KEY(school_id,member_id) REFERENCES school_member(school_id,id)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_520_ci;
