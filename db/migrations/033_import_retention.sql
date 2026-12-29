ALTER TABLE import_batch ADD created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  ADD cleared_at DATETIME(3), ADD KEY retention(school_id,created_at);
