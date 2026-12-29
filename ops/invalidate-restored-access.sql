-- Only after integrity checks on an isolated, restored P10/P11 copy.
START TRANSACTION;
UPDATE session SET revoked_at=UTC_TIMESTAMP() WHERE revoked_at IS NULL;
UPDATE invite SET used_at=UTC_TIMESTAMP() WHERE used_at IS NULL;
DELETE FROM school_consent;
COMMIT;
