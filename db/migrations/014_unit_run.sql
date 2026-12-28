CREATE TABLE unit_run (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id BIGINT UNSIGNED NOT NULL,
  UNIQUE(school_id,id),
  FOREIGN KEY(school_id) REFERENCES school(id),
  version_id BIGINT UNSIGNED NOT NULL,
  class_id BIGINT UNSIGNED NOT NULL,
  due DATE NOT NULL,
  revision INT UNSIGNED NOT NULL DEFAULT 1,
  UNIQUE(version_id,class_id),
  FOREIGN KEY(school_id,version_id) REFERENCES unit_version(school_id,id),
  FOREIGN KEY(school_id,class_id) REFERENCES course_class(school_id,id)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_520_ci;
