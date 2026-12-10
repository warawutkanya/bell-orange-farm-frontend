CREATE TABLE IF NOT EXISTS users (
  user_id VARCHAR(64) NOT NULL,
  username VARCHAR(100) NOT NULL,
  display_name VARCHAR(150) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(32) NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id),
  UNIQUE KEY uq_users_username (username),
  KEY idx_users_role_active (role, active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS customers (
  customer_id VARCHAR(64) NOT NULL,
  name VARCHAR(150) NOT NULL,
  phone VARCHAR(50) NOT NULL,
  address TEXT NOT NULL,
  outstanding_baskets INT UNSIGNED NOT NULL DEFAULT 0,
  lifetime_orders INT UNSIGNED NOT NULL DEFAULT 0,
  lifetime_sales DECIMAL(14,2) NOT NULL DEFAULT 0,
  price_history JSON NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (customer_id),
  UNIQUE KEY uq_customers_phone (phone),
  KEY idx_customers_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS products (
  product_id VARCHAR(64) NOT NULL,
  name VARCHAR(150) NOT NULL,
  format VARCHAR(40) NOT NULL,
  grade VARCHAR(32) NULL,
  grade_allocations JSON NULL,
  unit VARCHAR(30) NOT NULL,
  kg_per_unit DECIMAL(12,3) NOT NULL,
  box_stock_key VARCHAR(64) NULL,
  prices_by_channel JSON NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (product_id),
  KEY idx_products_active_name (active, name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS stock_lots (
  lot_id VARCHAR(64) NOT NULL,
  source VARCHAR(100) NOT NULL,
  received_at DATE NOT NULL,
  expires_at DATE NOT NULL,
  received_kg DECIMAL(12,3) NOT NULL,
  remaining_kg DECIMAL(12,3) NOT NULL,
  received_kg_by_grade JSON NOT NULL,
  remaining_kg_by_grade JSON NOT NULL,
  cost_per_kg DECIMAL(12,4) NULL,
  cost_by_grade JSON NULL,
  basket_count INT UNSIGNED NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (lot_id),
  KEY idx_stock_lots_fifo (received_at, expires_at),
  KEY idx_stock_lots_source (source)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS inventory_boxes (
  box_type VARCHAR(64) NOT NULL,
  quantity INT UNSIGNED NOT NULL DEFAULT 0,
  unit_cost DECIMAL(12,2) NOT NULL DEFAULT 0,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (box_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS orders (
  order_id VARCHAR(100) NOT NULL,
  customer_id VARCHAR(64) NOT NULL,
  customer_name VARCHAR(150) NOT NULL,
  customer_phone VARCHAR(50) NOT NULL DEFAULT '',
  customer_address TEXT NOT NULL,
  channel VARCHAR(100) NOT NULL,
  order_date DATE NOT NULL,
  delivery_date DATE NULL,
  boxes INT UNSIGNED NOT NULL DEFAULT 0,
  basket_count INT UNSIGNED NOT NULL DEFAULT 0,
  orange_kg DECIMAL(12,3) NOT NULL DEFAULT 0,
  total_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  cost_of_goods DECIMAL(14,2) NULL,
  box_cost_of_goods DECIMAL(14,2) NOT NULL DEFAULT 0,
  subtotal DECIMAL(14,2) NOT NULL DEFAULT 0,
  discount DECIMAL(14,2) NOT NULL DEFAULT 0,
  delivery_fee DECIMAL(14,2) NOT NULL DEFAULT 0,
  payment_method VARCHAR(32) NOT NULL,
  payment_status VARCHAR(32) NOT NULL,
  deposit DECIMAL(14,2) NOT NULL DEFAULT 0,
  remaining_due DECIMAL(14,2) NOT NULL DEFAULT 0,
  due_date DATE NULL,
  pre_order TINYINT(1) NOT NULL DEFAULT 0,
  allocated TINYINT(1) NOT NULL DEFAULT 1,
  status VARCHAR(32) NOT NULL,
  payment_slip_available TINYINT(1) NOT NULL DEFAULT 0,
  items JSON NOT NULL,
  stock_reservation_ledger JSON NULL,
  transfer_order TINYINT(1) NOT NULL DEFAULT 0,
  transferred_in_kg DECIMAL(12,3) NOT NULL DEFAULT 0,
  transferred_out_kg DECIMAL(12,3) NOT NULL DEFAULT 0,
  refund_due DECIMAL(14,2) NOT NULL DEFAULT 0,
  refund_status VARCHAR(32) NULL,
  refunded_at DATE NULL,
  cancelled_at DATE NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (order_id),
  KEY idx_orders_date_status (order_date, status),
  KEY idx_orders_delivery_date (delivery_date),
  KEY idx_orders_customer_date (customer_id, order_date),
  KEY idx_orders_payment_due (payment_status, due_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS order_payment_slips (
  order_id VARCHAR(100) NOT NULL,
  mime_type VARCHAR(40) NOT NULL,
  image_data MEDIUMBLOB NOT NULL,
  uploaded_by VARCHAR(64) NULL,
  uploaded_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS finance_documents (
  record_type VARCHAR(32) NOT NULL,
  record_id VARCHAR(100) NOT NULL,
  document_type VARCHAR(32) NOT NULL,
  mime_type VARCHAR(64) NOT NULL,
  file_name VARCHAR(200) NOT NULL,
  file_data MEDIUMBLOB NOT NULL,
  uploaded_by VARCHAR(64) NULL,
  uploaded_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (record_type, record_id, document_type),
  KEY idx_finance_documents_record (record_type, record_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS baskets (
  basket_id VARCHAR(64) NOT NULL,
  customer_id VARCHAR(64) NOT NULL,
  customer_name VARCHAR(150) NOT NULL,
  quantity_outstanding INT UNSIGNED NOT NULL DEFAULT 0,
  last_movement DATE NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (basket_id),
  UNIQUE KEY uq_baskets_customer (customer_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS basket_movements (
  movement_id VARCHAR(64) NOT NULL,
  basket_id VARCHAR(64) NOT NULL,
  customer_id VARCHAR(64) NOT NULL,
  customer_name VARCHAR(150) NOT NULL,
  movement_type VARCHAR(40) NOT NULL,
  basket_type VARCHAR(64) NULL,
  movement_category VARCHAR(40) NOT NULL DEFAULT 'basket',
  lot_id VARCHAR(100) NULL,
  lot_no VARCHAR(100) NULL,
  reference_id VARCHAR(100) NULL,
  operator_user_id VARCHAR(64) NULL,
  operator_name VARCHAR(150) NOT NULL DEFAULT '',
  quantity INT UNSIGNED NOT NULL,
  quantity_before INT UNSIGNED NOT NULL DEFAULT 0,
  quantity_after INT UNSIGNED NOT NULL DEFAULT 0,
  reason TEXT NULL,
  reversed_movement_id VARCHAR(64) NULL,
  reversal_reason TEXT NULL,
  reversed_at TIMESTAMP NULL,
  occurred_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  movement_date DATE NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (movement_id),
  KEY idx_basket_movements_customer_date (customer_id, movement_date),
  KEY idx_basket_movements_category_date (movement_category, movement_date),
  KEY idx_basket_movements_lot (lot_id),
  KEY idx_basket_movements_reference (reference_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payables (
  payable_id VARCHAR(64) NOT NULL,
  payable_type VARCHAR(40) NOT NULL,
  supplier VARCHAR(150) NOT NULL,
  description VARCHAR(255) NOT NULL,
  amount DECIMAL(14,2) NOT NULL,
  payable_date DATE NOT NULL,
  due_date DATE NOT NULL,
  paid TINYINT(1) NOT NULL DEFAULT 0,
  paid_at DATE NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (payable_id),
  KEY idx_payables_paid_due (paid, due_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS claims (
  claim_id VARCHAR(64) NOT NULL,
  order_id VARCHAR(100) NOT NULL,
  customer_id VARCHAR(64) NOT NULL,
  customer_name VARCHAR(150) NOT NULL,
  issue VARCHAR(100) NOT NULL,
  grade VARCHAR(32) NULL,
  quantity DECIMAL(12,3) NOT NULL,
  action VARCHAR(32) NOT NULL,
  amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  note TEXT NOT NULL,
  status VARCHAR(32) NOT NULL,
  resolution VARCHAR(32) NULL,
  resolution_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  write_off_cost DECIMAL(14,2) NOT NULL DEFAULT 0,
  claim_date DATE NOT NULL,
  resolved_at DATE NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (claim_id),
  KEY idx_claims_order_status (order_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS transfers (
  transfer_id VARCHAR(64) NOT NULL,
  source_order_id VARCHAR(100) NOT NULL,
  source_customer VARCHAR(150) NOT NULL,
  destination_type VARCHAR(32) NOT NULL,
  destination_order_id VARCHAR(100) NULL,
  destination VARCHAR(150) NOT NULL,
  orange_kg DECIMAL(12,3) NOT NULL,
  transfer_date DATE NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (transfer_id),
  KEY idx_transfers_source_date (source_order_id, transfer_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS refund_history (
  refund_id VARCHAR(64) NOT NULL,
  order_id VARCHAR(100) NOT NULL,
  customer_id VARCHAR(64) NOT NULL,
  customer_name VARCHAR(150) NOT NULL,
  amount DECIMAL(14,2) NOT NULL,
  refund_date DATE NOT NULL,
  method VARCHAR(40) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (refund_id),
  KEY idx_refund_history_customer_date (customer_id, refund_date),
  KEY idx_refund_history_order (order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
