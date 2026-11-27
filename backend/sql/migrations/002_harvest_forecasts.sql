CREATE TABLE IF NOT EXISTS harvest_forecasts (
  forecast_id VARCHAR(64) NOT NULL,
  expected_date DATE NOT NULL,
  estimated_kg DECIMAL(12,3) NOT NULL DEFAULT 0,
  grade_allocations JSON NOT NULL,
  source VARCHAR(100) NOT NULL DEFAULT '',
  status VARCHAR(32) NOT NULL DEFAULT 'planned',
  received_lot_id VARCHAR(64) NULL,
  created_by VARCHAR(64) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (forecast_id),
  KEY idx_harvest_forecasts_date_status (expected_date, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
