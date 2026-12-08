ALTER TABLE audit_logs
  ADD COLUMN actor_role VARCHAR(40) NULL AFTER actor_user_id,
  ADD COLUMN module VARCHAR(80) NULL AFTER actor_role,
  ADD COLUMN action_type VARCHAR(80) NULL AFTER module,
  ADD COLUMN reference_id VARCHAR(100) NULL AFTER action_type,
  ADD COLUMN before_json JSON NULL AFTER reference_id,
  ADD COLUMN after_json JSON NULL AFTER before_json,
  ADD COLUMN reason TEXT NULL AFTER after_json;

ALTER TABLE audit_logs
  ADD KEY idx_audit_logs_actor_role (actor_role),
  ADD KEY idx_audit_logs_module (module),
  ADD KEY idx_audit_logs_action_type (action_type),
  ADD KEY idx_audit_logs_reference_id (reference_id),
  ADD KEY idx_audit_logs_created_at (created_at);
