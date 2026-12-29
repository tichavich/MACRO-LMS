CREATE TABLE worker_job (
  school_id BIGINT UNSIGNED NOT NULL,
  run_id BIGINT UNSIGNED NOT NULL,
  status ENUM('READY','LEASED','RETRY','DEAD') NOT NULL DEFAULT 'READY',
  attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
  lease_token CHAR(36),
  lease_until DATETIME(3),
  next_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  succeeded_at DATETIME(3),
  failed_at DATETIME(3),
  failure ENUM('CHECK','TIMEOUT'),
  PRIMARY KEY(school_id,run_id),
  KEY review(school_id,status,next_at),
  FOREIGN KEY(school_id,run_id) REFERENCES unit_run(school_id,id),
  CHECK ((status='LEASED' AND lease_token IS NOT NULL AND lease_until IS NOT NULL)
    OR (status<>'LEASED' AND lease_token IS NULL AND lease_until IS NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_520_ci;
