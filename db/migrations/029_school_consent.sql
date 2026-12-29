CREATE TABLE school_consent (
  source_id BIGINT UNSIGNED PRIMARY KEY,
  target_id BIGINT UNSIGNED NOT NULL,
  role ENUM('TEACHER','REGISTRAR','GUARDIAN','ADMIN') NOT NULL,
  digest BINARY(32) NOT NULL UNIQUE,
  expires_at DATETIME NOT NULL,
  FOREIGN KEY (source_id) REFERENCES school_member(id),
  FOREIGN KEY (target_id) REFERENCES school(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_520_ci;
