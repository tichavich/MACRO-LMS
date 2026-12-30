CREATE TABLE quiz_attempt (
  enrollment_id BIGINT UNSIGNED PRIMARY KEY,
  school_id BIGINT UNSIGNED NOT NULL,
  started_ms BIGINT UNSIGNED NOT NULL,
  ends_ms BIGINT UNSIGNED NOT NULL,
  closed_ms BIGINT UNSIGNED,
  revision INT UNSIGNED NOT NULL DEFAULT 0,
  responses JSON NOT NULL,
  grading JSON,
  released_ms BIGINT UNSIGNED,
  INDEX(school_id,closed_ms,ends_ms),
  FOREIGN KEY(school_id,enrollment_id) REFERENCES run_enrollment(school_id,id)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_520_ci;
