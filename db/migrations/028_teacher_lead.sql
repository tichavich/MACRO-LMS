ALTER TABLE class_member
  ADD is_lead BOOLEAN NOT NULL DEFAULT FALSE,
  ADD lead_class BIGINT UNSIGNED GENERATED ALWAYS AS (IF(active AND is_lead,class_id,NULL)) PERSISTENT,
  ADD UNIQUE KEY one_lead_per_room (lead_class);
