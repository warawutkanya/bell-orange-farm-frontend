ALTER TABLE basket_movements
  ADD COLUMN basket_type VARCHAR(64) NULL AFTER basket_id,
  ADD COLUMN movement_category VARCHAR(40) NOT NULL DEFAULT 'basket' AFTER movement_type,
  ADD COLUMN lot_id VARCHAR(100) NULL AFTER movement_category,
  ADD COLUMN lot_no VARCHAR(100) NULL AFTER lot_id,
  ADD COLUMN reference_id VARCHAR(100) NULL AFTER lot_no,
  ADD COLUMN operator_user_id VARCHAR(64) NULL AFTER reference_id,
  ADD COLUMN operator_name VARCHAR(150) NOT NULL DEFAULT '' AFTER operator_user_id,
  ADD COLUMN quantity_before INT UNSIGNED NOT NULL DEFAULT 0 AFTER quantity,
  ADD COLUMN quantity_after INT UNSIGNED NOT NULL DEFAULT 0 AFTER quantity_before,
  ADD COLUMN reason TEXT NULL AFTER quantity_after,
  ADD COLUMN reversed_movement_id VARCHAR(64) NULL AFTER reason,
  ADD COLUMN reversal_reason TEXT NULL AFTER reversed_movement_id,
  ADD COLUMN reversed_at TIMESTAMP NULL AFTER reversal_reason,
  ADD COLUMN occurred_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP AFTER reversed_at;

ALTER TABLE basket_movements
  ADD KEY idx_basket_movements_category_date (movement_category, movement_date),
  ADD KEY idx_basket_movements_lot (lot_id),
  ADD KEY idx_basket_movements_reference (reference_id);
