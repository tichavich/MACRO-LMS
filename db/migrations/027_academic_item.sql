CREATE TABLE academic_item (
 school_id BIGINT UNSIGNED NOT NULL,
 kind ENUM('TERM','SUBJECT') NOT NULL,
 code VARCHAR(64) NOT NULL,
 name VARCHAR(150) NOT NULL,
 school_year SMALLINT UNSIGNED,
 PRIMARY KEY(school_id,kind,code),
 FOREIGN KEY(school_id) REFERENCES school(id),
 CHECK ((kind='TERM' AND school_year IS NOT NULL AND school_year BETWEEN 1000 AND 9999) OR (kind='SUBJECT' AND school_year IS NULL))
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_520_ci;
