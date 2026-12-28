CREATE TABLE school_member (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  school_id BIGINT UNSIGNED NOT NULL,
  UNIQUE(school_id,id),
  FOREIGN KEY(school_id) REFERENCES school(id),
  user_id BIGINT UNSIGNED NOT NULL,
  display_name VARCHAR(150) NOT NULL,
  role ENUM('ADMIN','REGISTRAR','TEACHER','STUDENT','GUARDIAN') NOT NULL,
  student_code VARCHAR(64),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE(school_id,user_id,role),
  UNIQUE(school_id,student_code),
  FOREIGN KEY(user_id) REFERENCES user_account(id)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_520_ci;
