CREATE TABLE IF NOT EXISTS sessions (
  session_id VARCHAR(64) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  token_hash CHAR(64) NOT NULL,
  expires_at DATETIME NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (session_id),
  UNIQUE KEY uq_sessions_token_hash (token_hash),
  KEY idx_sessions_user_expiry (user_id, expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS channel_pricing (
  product_id VARCHAR(64) NOT NULL,
  channel VARCHAR(100) NOT NULL,
  unit_price DECIMAL(14,2) NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (product_id, channel),
  KEY idx_channel_pricing_channel (channel)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS orange_kg_stock (
  grade VARCHAR(32) NOT NULL,
  quantity_kg DECIMAL(12,3) NOT NULL DEFAULT 0,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (grade)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS box_stock (
  box_type VARCHAR(64) NOT NULL,
  quantity INT UNSIGNED NOT NULL DEFAULT 0,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (box_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS receiving_records (
  receiving_id VARCHAR(64) NOT NULL,
  lot_id VARCHAR(64) NOT NULL,
  source VARCHAR(100) NOT NULL,
  supplier VARCHAR(150) NULL,
  received_at DATE NOT NULL,
  received_kg DECIMAL(12,3) NOT NULL,
  basket_count INT UNSIGNED NOT NULL DEFAULT 0,
  cost_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  payable_id VARCHAR(64) NULL,
  details JSON NOT NULL,
  created_by VARCHAR(64) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (receiving_id),
  UNIQUE KEY uq_receiving_lot (lot_id),
  KEY idx_receiving_date (received_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS outbound_records (
  outbound_id VARCHAR(64) NOT NULL,
  outbound_type VARCHAR(40) NOT NULL,
  destination VARCHAR(150) NOT NULL,
  outbound_date DATE NOT NULL,
  orange_kg DECIMAL(12,3) NOT NULL DEFAULT 0,
  basket_count INT UNSIGNED NOT NULL DEFAULT 0,
  details JSON NOT NULL,
  created_by VARCHAR(64) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (outbound_id),
  KEY idx_outbound_date_type (outbound_date, outbound_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS order_items (
  order_id VARCHAR(100) NOT NULL,
  item_index INT UNSIGNED NOT NULL,
  item_id VARCHAR(64) NOT NULL,
  product_id VARCHAR(64) NULL,
  name VARCHAR(150) NOT NULL,
  quantity DECIMAL(12,3) NOT NULL,
  unit VARCHAR(30) NOT NULL,
  unit_price DECIMAL(14,2) NOT NULL,
  kg_per_unit DECIMAL(12,3) NOT NULL,
  line_total DECIMAL(14,2) NOT NULL,
  details JSON NOT NULL,
  PRIMARY KEY (order_id, item_index),
  KEY idx_order_items_product (product_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS stock_reservations (
  reservation_id VARCHAR(64) NOT NULL,
  order_id VARCHAR(100) NOT NULL,
  allocation_type VARCHAR(16) NOT NULL,
  lot_id VARCHAR(64) NULL,
  grade VARCHAR(32) NULL,
  box_type VARCHAR(64) NULL,
  quantity DECIMAL(12,3) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'reserved',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (reservation_id),
  KEY idx_stock_reservations_order (order_id, status),
  KEY idx_stock_reservations_lot_grade (lot_id, grade, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS audit_logs (
  audit_id VARCHAR(64) NOT NULL,
  actor_user_id VARCHAR(64) NULL,
  action VARCHAR(80) NOT NULL,
  entity_type VARCHAR(80) NOT NULL,
  entity_id VARCHAR(100) NULL,
  details JSON NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (audit_id),
  KEY idx_audit_entity_created (entity_type, entity_id, created_at),
  KEY idx_audit_actor_created (actor_user_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS system_settings (
  setting_key VARCHAR(100) NOT NULL,
  setting_value JSON NOT NULL,
  updated_by VARCHAR(64) NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (setting_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS farm_state (
  state_id VARCHAR(32) NOT NULL,
  revision BIGINT UNSIGNED NOT NULL DEFAULT 1,
  state_json JSON NOT NULL,
  updated_by VARCHAR(64) NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (state_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
