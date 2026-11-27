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

      await executeFile(connection, join(migrationDirectory, name))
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
