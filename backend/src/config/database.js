import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import process from 'node:process'
import mysql from 'mysql2/promise'

const isTiDB = Boolean(process.env.TIDB_HOST)
const environment = isTiDB
  ? {
      host: process.env.TIDB_HOST,
      port: process.env.TIDB_PORT || '4000',
      user: process.env.TIDB_USER,
      password: process.env.TIDB_PASSWORD,
      database: process.env.TIDB_DATABASE,
      ssl: process.env.DB_SSL,
    }
  : {
      host: process.env.DB_HOST,
      port: process.env.DB_PORT,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      ssl: process.env.DB_SSL,
    }

for (const field of ['host', 'port', 'user', 'password', 'database']) {
  if (!environment[field]) {
    const prefix = isTiDB ? 'TIDB_' : 'DB_'
    const variableName = {
      host: `${prefix}HOST`,
      port: `${prefix}PORT`,
      user: `${prefix}USER`,
      password: `${prefix}PASSWORD`,
      database: isTiDB ? 'TIDB_DATABASE' : 'DB_NAME',
    }[field]
    throw new Error(`Missing required environment variable: ${variableName}`)
  }
}

const port = Number(environment.port)
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error(isTiDB ? 'TIDB_PORT must be a valid TCP port number.' : 'DB_PORT must be a valid TCP port number.')
}
if (isTiDB && port !== 4000) {
  throw new Error('TIDB_PORT must be 4000.')
}
if (isTiDB && environment.ssl !== 'true') {
  throw new Error('DB_SSL=true is required for TiDB connections.')
}

const ssl = environment.ssl === 'true'
  ? {
      rejectUnauthorized: true,
      minVersion: 'TLSv1.2',
      ...(process.env.TIDB_SSL_CA_PATH
        ? { ca: readFileSync(resolve(process.env.TIDB_SSL_CA_PATH), 'utf8') }
        : {}),
    }
  : undefined

const pool = mysql.createPool({
  host: environment.host,
  port,
  user: environment.user,
  password: environment.password,
  database: environment.database,
  ssl,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  charset: 'utf8mb4',
})

export default pool
