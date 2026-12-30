CREATE TABLE quiz_decision (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id BIGINT UNSIGNED NOT NULL,
  enrollment_id BIGINT UNSIGNED NOT NULL,
  actor_id BIGINT UNSIGNED NOT NULL,
  round_no INT UNSIGNED NOT NULL,
  kind ENUM('incident','resolve','grant','cancel','retake') NOT NULL,
  reason VARCHAR(1000) NOT NULL,
  at_ms BIGINT UNSIGNED NOT NULL,
  previous_attempt JSON,
  INDEX(enrollment_id,id),
  FOREIGN KEY(school_id,enrollment_id) REFERENCES run_enrollment(school_id,id),
  FOREIGN KEY(school_id,actor_id) REFERENCES school_member(school_id,id)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_520_ci;
