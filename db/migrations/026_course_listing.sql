CREATE TABLE course_listing (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id BIGINT UNSIGNED NOT NULL,
  owner_id BIGINT UNSIGNED NOT NULL,
  draft JSON NOT NULL,
  published JSON,
  published_at DATETIME(3),
  revision INT UNSIGNED NOT NULL DEFAULT 1,
  demo_key VARCHAR(32),
  UNIQUE (school_id,demo_key),
  INDEX (published_at,id),
  FOREIGN KEY (school_id,owner_id) REFERENCES school_member(school_id,id),
  CHECK ((published IS NULL) = (published_at IS NULL))
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_520_ci;
