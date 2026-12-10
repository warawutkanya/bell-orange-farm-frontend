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
