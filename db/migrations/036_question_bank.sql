CREATE TABLE question_bank (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id BIGINT UNSIGNED NOT NULL,
  author_id BIGINT UNSIGNED NOT NULL,
  question JSON NOT NULL,
  fingerprint BINARY(32) NOT NULL,
  archived BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE(school_id,author_id,fingerprint),
  INDEX(school_id,author_id,archived,id),
  FOREIGN KEY(school_id,author_id) REFERENCES school_member(school_id,id)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_520_ci;
