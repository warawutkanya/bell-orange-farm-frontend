ALTER TABLE basket_movements ADD COLUMN basket_type VARCHAR(64) NULL;

ALTER TABLE basket_movements ADD COLUMN movement_category VARCHAR(40) NOT NULL DEFAULT 'basket';

ALTER TABLE basket_movements ADD COLUMN lot_id VARCHAR(100) NULL;

ALTER TABLE basket_movements ADD COLUMN lot_no VARCHAR(100) NULL;

ALTER TABLE basket_movements ADD COLUMN reference_id VARCHAR(100) NULL;

ALTER TABLE basket_movements ADD COLUMN operator_user_id VARCHAR(64) NULL;

ALTER TABLE basket_movements ADD COLUMN operator_name VARCHAR(150) NOT NULL DEFAULT '';

ALTER TABLE basket_movements ADD COLUMN quantity_before INT UNSIGNED NOT NULL DEFAULT 0;

ALTER TABLE basket_movements ADD COLUMN quantity_after INT UNSIGNED NOT NULL DEFAULT 0;

ALTER TABLE basket_movements ADD COLUMN reason TEXT NULL;

ALTER TABLE basket_movements ADD COLUMN reversed_movement_id VARCHAR(64) NULL;

ALTER TABLE basket_movements ADD COLUMN reversal_reason TEXT NULL;

ALTER TABLE basket_movements ADD COLUMN reversed_at TIMESTAMP NULL;

ALTER TABLE basket_movements ADD COLUMN occurred_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE basket_movements
  ADD KEY idx_basket_movements_category_date (movement_category, movement_date),
  ADD KEY idx_basket_movements_lot (lot_id),
  ADD KEY idx_basket_movements_reference (reference_id);
