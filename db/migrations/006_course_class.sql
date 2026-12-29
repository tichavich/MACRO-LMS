CREATE TABLE course_class (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id BIGINT UNSIGNED NOT NULL,
  UNIQUE(school_id,id),
  FOREIGN KEY(school_id) REFERENCES school(id),
  term_code VARCHAR(64) NOT NULL,
  offering_code VARCHAR(64) NOT NULL,
  class_code VARCHAR(64) NOT NULL,
  UNIQUE(school_id,term_code,offering_code,class_code)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_520_ci;
