import { readdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import process from 'node:process'

const usesTiDB = Boolean(process.env.TIDB_HOST)
const permitsLocalDatabase = process.env.ALLOW_LOCAL_DATABASE_MIGRATIONS === 'true'
if (
  (usesTiDB &&
    (!process.env.TIDB_USER ||
      !process.env.TIDB_PASSWORD ||
      !process.env.TIDB_DATABASE ||
      process.env.TIDB_PORT !== '4000' ||
      process.env.DB_SSL !== 'true')) ||
  (!usesTiDB && !permitsLocalDatabase)
) {
  throw new Error(
    'Migration requires full TiDB TLS configuration. Local MySQL migration is only allowed when ALLOW_LOCAL_DATABASE_MIGRATIONS=true.',
  )
}

const { default: pool } = await import('../config/database.js')
const currentDirectory = dirname(fileURLToPath(import.meta.url))
const sqlDirectory = join(currentDirectory, '..', '..', 'sql')

function splitStatements(sql) {
  return sql
    .split(/;\s*(?:\r?\n|$)/)
    .map((statement) => statement.trim())
    .filter(Boolean)
}

async function executeFile(connection, path) {
  const contents = await readFile(path, 'utf8')
  for (const statement of splitStatements(contents)) {
    await connection.query(statement)
  }
}

async function addMissingCustomerCreditBalance(connection) {
  const [columns] = await connection.execute(
    `SELECT COLUMN_NAME FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'customers'
       AND COLUMN_NAME = 'claim_credit_balance'`,
  )
  if (columns.length === 0) {
    await connection.query(
      'ALTER TABLE customers ADD COLUMN claim_credit_balance DECIMAL(14,2) NOT NULL DEFAULT 0 AFTER lifetime_sales',
    )
  }
}

async function ensureOrderPaymentSlipSchema(connection) {
  await addMissingColumn(
    connection,
    'orders',
    'payment_slip_available',
    'payment_slip_available TINYINT(1) NOT NULL DEFAULT 0 AFTER status',
  )
  await executeFile(connection, join(sqlDirectory, 'migrations', '009_order_payment_slips.sql'))
}

async function addMissingColumn(connection, tableName, columnName, definition) {
  const [columns] = await connection.execute(
    `SELECT COLUMN_NAME FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [tableName, columnName],
  )
  if (columns.length === 0) {
    await connection.query(`ALTER TABLE ${tableName} ADD COLUMN ${definition}`)
  }
}

async function addMissingIndex(connection, tableName, indexName, definition) {
  const [indexes] = await connection.execute(
    `SELECT INDEX_NAME FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?`,
    [tableName, indexName],
  )
  if (indexes.length === 0) {
    await connection.query(`ALTER TABLE ${tableName} ADD INDEX ${definition}`)
  }
}

async function ensureBasketMovementAuditColumns(connection) {
    await addMissingColumn(connection, 'basket_movements', 'basket_type', 'basket_type VARCHAR(64) NULL')
    await addMissingColumn(connection, 'basket_movements', 'movement_category', "movement_category VARCHAR(40) NOT NULL DEFAULT 'basket'")
    await addMissingColumn(connection, 'basket_movements', 'lot_id', 'lot_id VARCHAR(100) NULL')
    await addMissingColumn(connection, 'basket_movements', 'lot_no', 'lot_no VARCHAR(100) NULL')
    await addMissingColumn(connection, 'basket_movements', 'reference_id', 'reference_id VARCHAR(100) NULL')
    await addMissingColumn(connection, 'basket_movements', 'operator_user_id', 'operator_user_id VARCHAR(64) NULL')
    await addMissingColumn(connection, 'basket_movements', 'operator_name', "operator_name VARCHAR(150) NOT NULL DEFAULT ''")
    await addMissingColumn(connection, 'basket_movements', 'quantity_before', 'quantity_before INT UNSIGNED NOT NULL DEFAULT 0')
    await addMissingColumn(connection, 'basket_movements', 'quantity_after', 'quantity_after INT UNSIGNED NOT NULL DEFAULT 0')
    await addMissingColumn(connection, 'basket_movements', 'reason', 'reason TEXT NULL')
    await addMissingColumn(connection, 'basket_movements', 'reversed_movement_id', 'reversed_movement_id VARCHAR(64) NULL')
    await addMissingColumn(connection, 'basket_movements', 'reversal_reason', 'reversal_reason TEXT NULL')
    await addMissingColumn(connection, 'basket_movements', 'reversed_at', 'reversed_at TIMESTAMP NULL')
    await addMissingColumn(connection, 'basket_movements', 'occurred_at', 'occurred_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP')
    await addMissingIndex(connection, 'basket_movements', 'idx_basket_movements_category_date', 'idx_basket_movements_category_date (movement_category, movement_date)')
    await addMissingIndex(connection, 'basket_movements', 'idx_basket_movements_lot', 'idx_basket_movements_lot (lot_id)')
    await addMissingIndex(connection, 'basket_movements', 'idx_basket_movements_reference', 'idx_basket_movements_reference (reference_id)')
}

async function ensureActivityAuditColumns(connection) {
    await addMissingColumn(connection, 'audit_logs', 'actor_role', 'actor_role VARCHAR(40) NULL')
    await addMissingColumn(connection, 'audit_logs', 'module', 'module VARCHAR(80) NULL')
    await addMissingColumn(connection, 'audit_logs', 'action_type', 'action_type VARCHAR(80) NULL')
    await addMissingColumn(connection, 'audit_logs', 'reference_id', 'reference_id VARCHAR(100) NULL')
    await addMissingColumn(connection, 'audit_logs', 'before_json', 'before_json JSON NULL')
    await addMissingColumn(connection, 'audit_logs', 'after_json', 'after_json JSON NULL')
    await addMissingColumn(connection, 'audit_logs', 'reason', 'reason TEXT NULL')
    await addMissingIndex(connection, 'audit_logs', 'idx_audit_logs_actor_role', 'idx_audit_logs_actor_role (actor_role)')
    await addMissingIndex(connection, 'audit_logs', 'idx_audit_logs_module', 'idx_audit_logs_module (module)')
    await addMissingIndex(connection, 'audit_logs', 'idx_audit_logs_action_type', 'idx_audit_logs_action_type (action_type)')
    await addMissingIndex(connection, 'audit_logs', 'idx_audit_logs_reference_id', 'idx_audit_logs_reference_id (reference_id)')
    await addMissingIndex(connection, 'audit_logs', 'idx_audit_logs_created_at', 'idx_audit_logs_created_at (created_at)')
}

async function migrate() {
  const connection = await pool.getConnection()
  try {
    const schema = await readFile(join(sqlDirectory, 'schema.sql'), 'utf8')
    for (const statement of splitStatements(schema)) {
      await connection.query(statement)
    }

    await connection.query(
      `CREATE TABLE IF NOT EXISTS schema_migrations (
        version VARCHAR(120) NOT NULL,
        applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (version)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
    )
    await addMissingCustomerCreditBalance(connection)

    const migrationDirectory = join(sqlDirectory, 'migrations')
    const migrationFiles = (await readdir(migrationDirectory))
      .filter((name) => name.endsWith('.sql'))
      .sort()

    for (const name of migrationFiles) {
      const [applied] = await connection.execute(
        'SELECT version FROM schema_migrations WHERE version = ?',
        [name],
      )
      if (applied.length > 0) {
        continue
      }

      if (name === '007_basket_movement_audit.sql') {
        await ensureBasketMovementAuditColumns(connection)
      } else if (name === '008_activity_audit_fields.sql') {
        await ensureActivityAuditColumns(connection)
      } else if (name === '009_order_payment_slips.sql') {
        await ensureOrderPaymentSlipSchema(connection)
      } else {
        await executeFile(connection, join(migrationDirectory, name))
      }
      await connection.execute('INSERT INTO schema_migrations (version) VALUES (?)', [name])
      console.log(`Applied migration ${name}.`)
    }
  } finally {
    connection.release()
    await pool.end()
  }
}

migrate().catch((error) => {
  console.error('TiDB migration failed.', error)
  process.exitCode = 1
})
