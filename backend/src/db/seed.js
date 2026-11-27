import { randomUUID } from 'node:crypto'
import process from 'node:process'
import {
  defaultBaskets,
  defaultBoxStock,
  defaultCustomers,
  defaultMasterData,
  defaultOrangeKgStock,
  defaultPayables,
  defaultProducts,
  defaultSalesChannels,
  defaultStockLots,
} from '../../../src/context/orangeFarmDefaults.js'
import { hashPassword } from '../auth.js'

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
    'Seed requires full TiDB TLS configuration. Local MySQL seed is only allowed when ALLOW_LOCAL_DATABASE_MIGRATIONS=true.',
  )
}

const configuredUsers = process.env.APP_USERS_JSON
if (!configuredUsers) {
  throw new Error('APP_USERS_JSON must define the initial admin, order_taker, and staff users.')
}

let users
try {
  users = JSON.parse(configuredUsers)
} catch (error) {
  throw new Error('APP_USERS_JSON must contain valid JSON.', { cause: error })
}

const requiredRoles = ['admin', 'order_taker', 'staff']
if (
  !Array.isArray(users) ||
  requiredRoles.some((role) => !users.some((user) => user?.role === role)) ||
  users.some(
    (user) =>
      typeof user?.username !== 'string' ||
      user.username.trim().length === 0 ||
      typeof user.password !== 'string' ||
      user.password.length < 8 ||
      !requiredRoles.includes(user.role),
  )
) {
  throw new Error(
    'APP_USERS_JSON must include valid users for admin, order_taker, and staff with passwords of at least 8 characters.',
  )
}

const { default: pool } = await import('../config/database.js')

function createInitialState(safeUsers) {
  return {
    orders: [],
    stockLots: defaultStockLots,
    orangeKgStock: defaultOrangeKgStock,
    boxStock: defaultBoxStock,
    baskets: defaultBaskets,
    claims: [],
    transfers: [],
    receivingRecords: [],
    outboundRecords: [],
    basketMovements: [],
    auditLogs: [],
    refundHistory: [],
    payables: defaultPayables,
    salesChannels: defaultSalesChannels,
    products: defaultProducts,
    masterData: defaultMasterData,
    stockThresholds: { '3': 45, '4': 50, '5': 45, '6': 30, juicing: 25 },
    harvestForecasts: [],
    users: safeUsers,
    customers: defaultCustomers,
  }
}

async function seed() {
  const connection = await pool.getConnection()
  try {
    await connection.beginTransaction()

    const safeUsers = []
    for (const user of users) {
      const userId = user.id || `USR-${randomUUID()}`
      const displayName = user.displayName || user.username
      const passwordHash = await hashPassword(user.password)
      await connection.execute(
        `INSERT IGNORE INTO users (user_id, username, display_name, password_hash, role)
         VALUES (?, ?, ?, ?, ?)`,
        [userId, user.username.trim(), displayName, passwordHash, user.role],
      )
      safeUsers.push({
        id: userId,
        username: user.username.trim(),
        displayName,
        role: user.role,
      })
    }

    for (const customer of defaultCustomers) {
      await connection.execute(
        `INSERT IGNORE INTO customers (
          customer_id, name, phone, address, outstanding_baskets,
          lifetime_orders, lifetime_sales, claim_credit_balance, price_history
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`,
        [
          customer.id,
          customer.name,
          customer.phone,
          customer.address,
          customer.outstandingBaskets || 0,
          customer.lifetimeOrders || 0,
          customer.lifetimeSales || 0,
          JSON.stringify(customer.priceHistory || []),
        ],
      )
    }

    for (const product of defaultProducts) {
      await connection.execute(
        `INSERT IGNORE INTO products (
          product_id, name, format, grade, grade_allocations, unit, kg_per_unit,
          box_stock_key, prices_by_channel, active
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [
          product.id,
          product.name,
          product.format,
          product.grade || null,
          product.gradeAllocations ? JSON.stringify(product.gradeAllocations) : null,
          product.unit,
          product.kgPerUnit,
          product.boxStockKey || null,
          JSON.stringify(product.prices),
        ],
      )
      for (const [channel, price] of Object.entries(product.prices)) {
        await connection.execute(
          `INSERT IGNORE INTO channel_pricing (product_id, channel, unit_price)
           VALUES (?, ?, ?)`,
          [product.id, channel, price],
        )
      }
    }

    for (const lot of defaultStockLots) {
      await connection.execute(
        `INSERT IGNORE INTO stock_lots (
          lot_id, source, received_at, expires_at, received_kg, remaining_kg,
          received_kg_by_grade, remaining_kg_by_grade, cost_per_kg, cost_by_grade,
          basket_count
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          lot.id,
          lot.source,
          lot.receivedAt,
          lot.expiresAt,
          lot.receivedKg,
          lot.remainingKg,
          JSON.stringify(lot.receivedKgByGrade),
          JSON.stringify(lot.remainingKgByGrade),
          lot.costPerKg ?? null,
          lot.costByGrade ? JSON.stringify(lot.costByGrade) : null,
          lot.basketCount || 0,
        ],
      )
    }

    for (const [grade, quantity] of Object.entries(defaultOrangeKgStock)) {
      await connection.execute(
        `INSERT IGNORE INTO orange_kg_stock (grade, quantity_kg) VALUES (?, ?)`,
        [grade, quantity],
      )
    }
    for (const [boxType, quantity] of Object.entries(defaultBoxStock)) {
      const unitCost = defaultMasterData.boxCosts[boxType] || 0
      await connection.execute(
        `INSERT IGNORE INTO inventory_boxes (box_type, quantity, unit_cost) VALUES (?, ?, ?)`,
        [boxType, quantity, unitCost],
      )
      await connection.execute(
        `INSERT IGNORE INTO box_stock (box_type, quantity) VALUES (?, ?)`,
        [boxType, quantity],
      )
    }

    for (const basket of defaultBaskets) {
      await connection.execute(
        `INSERT IGNORE INTO baskets (
          basket_id, customer_id, customer_name, quantity_outstanding, last_movement
        ) VALUES (?, ?, ?, ?, ?)`,
        [
          basket.id,
          basket.customerId,
          basket.customer,
          basket.quantityOutstanding,
          basket.lastMovement,
        ],
      )
    }

    for (const payable of defaultPayables) {
      await connection.execute(
        `INSERT IGNORE INTO payables (
          payable_id, payable_type, supplier, description, amount,
          payable_date, due_date, paid
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          payable.id,
          payable.type,
          payable.supplier,
          payable.description,
          payable.amount,
          payable.date,
          payable.dueDate,
          payable.paid ? 1 : 0,
        ],
      )
    }

    for (const [settingKey, value] of Object.entries({
      masterData: defaultMasterData,
      stockThresholds: { '3': 45, '4': 50, '5': 45, '6': 30, juicing: 25 },
      salesChannels: defaultSalesChannels,
    })) {
      await connection.execute(
        `INSERT IGNORE INTO system_settings (setting_key, setting_value)
         VALUES (?, ?)`,
        [settingKey, JSON.stringify(value)],
      )
    }
    const state = createInitialState(safeUsers)
    await connection.execute(
      `INSERT IGNORE INTO farm_state (state_id, revision, state_json)
       VALUES ('main', 1, ?)`,
      [JSON.stringify(state)],
    )

    await connection.commit()
    console.log('Initial users, master data, inventory, and farm state seeded.')
  } catch (error) {
    await connection.rollback()
    throw error
  } finally {
    connection.release()
    await pool.end()
  }
}

seed().catch((error) => {
  console.error('TiDB seed failed.', error)
  process.exitCode = 1
})
