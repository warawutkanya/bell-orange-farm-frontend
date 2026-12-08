import { Router } from 'express'
import pool from '../config/database.js'
import { requireRole } from '../auth.js'
import {
  createFarmStateController,
  getFarmStateSnapshot,
} from '../controllers/farmStateController.js'
import orangeEvents from '../events/orangeEvents.js'
import { createCashBasisSalesReport } from '../services/cashBasisSales.js'

function badRequest(message) {
  const error = new Error(message)
  error.status = 400
  return error
}

const modules = {
  preorders: {
    read: (state) => state.orders.filter((order) => order.preOrder),
    write(state, data) {
      if (!Array.isArray(data)) {
        throw badRequest('ข้อมูลพรีออเดอร์ต้องเป็นรายการ')
      }
      const regularOrders = state.orders.filter((order) => !order.preOrder)
      state.orders = [
        ...regularOrders,
        ...data.map((order) => ({ ...order, preOrder: true })),
      ]
    },
    append(state, record) {
      this.write(state, [
        ...this.read(state),
        { ...record, preOrder: true, allocated: false, status: 'preorder', stockReservation: null },
      ])
    },
  },
  claims: {
    read: (state) => state.claims,
    write(state, data) {
      if (!Array.isArray(data)) throw badRequest('ข้อมูลเคลมต้องเป็นรายการ')
      state.claims = data
    },
    append(state, record) {
      state.claims = [...state.claims, record]
    },
  },
  transfers: {
    read: (state) => ({ transfers: state.transfers, orders: state.orders }),
    write(state, data) {
      if (!Array.isArray(data?.transfers) || !Array.isArray(data?.orders)) {
        throw badRequest('ข้อมูลโยกส้มต้องมีรายการ transfers และ orders')
      }
      state.transfers = data.transfers
      state.orders = data.orders
    },
    append(state, data) {
      if (!data?.transfer || !Array.isArray(data.orders)) {
        throw badRequest('ข้อมูลโยกส้มต้องมี transfer และ orders')
      }
      this.write(state, {
        transfers: [...state.transfers, data.transfer],
        orders: data.orders,
      })
    },
  },
  'receiving-records': {
    read: (state) => ({
      receivingRecords: state.receivingRecords,
      stockLots: state.stockLots,
      orangeKgStock: state.orangeKgStock,
      boxStock: state.boxStock,
      baskets: state.baskets,
      payables: state.payables,
      harvestForecasts: state.harvestForecasts,
    }),
    write(state, data) {
      for (const field of [
        'receivingRecords',
        'stockLots',
        'orangeKgStock',
        'boxStock',
        'baskets',
        'payables',
        'harvestForecasts',
      ]) {
        if (!(field in (data || {}))) throw badRequest(`ข้อมูลรับเข้าขาด ${field}`)
        state[field] = data[field]
      }
    },
    append(state, data) {
      if (!data?.record) throw badRequest('กรุณาระบุรายการรับเข้า')
      const { record, ...inventory } = data
      this.write(state, {
        receivingRecords: [...state.receivingRecords, record],
        ...inventory,
      })
    },
  },
  'outbound-records': {
    read: (state) => ({
      outboundRecords: state.outboundRecords,
      stockLots: state.stockLots,
      orangeKgStock: state.orangeKgStock,
      boxStock: state.boxStock,
      basketMovements: state.basketMovements,
      baskets: state.baskets,
    }),
    write(state, data) {
      for (const field of [
        'outboundRecords',
        'stockLots',
        'orangeKgStock',
        'boxStock',
        'basketMovements',
        'baskets',
      ]) {
        if (!(field in (data || {}))) throw badRequest(`ข้อมูลส่งออกขาด ${field}`)
        state[field] = data[field]
      }
    },
    append(state, data) {
      if (!data?.record) throw badRequest('กรุณาระบุรายการส่งออก')
      const { record, ...inventory } = data
      this.write(state, {
        outboundRecords: [...state.outboundRecords, record],
        ...inventory,
      })
    },
  },
  stock: {
    read: (state) => ({
      stockLots: state.stockLots,
      orangeKgStock: state.orangeKgStock,
      boxStock: state.boxStock,
      baskets: state.baskets,
      stockThresholds: state.stockThresholds,
    }),
    write(state, data) {
      for (const field of [
        'stockLots',
        'orangeKgStock',
        'boxStock',
        'baskets',
        'stockThresholds',
      ]) {
        if (!(field in (data || {}))) throw badRequest(`ข้อมูลสต็อกขาด ${field}`)
        state[field] = data[field]
      }
    },
  },
  products: {
    read: (state) => ({ products: state.products, salesChannels: state.salesChannels }),
    write(state, data) {
      if (!Array.isArray(data?.products) || !Array.isArray(data?.salesChannels)) {
        throw badRequest('ข้อมูลสินค้าต้องมี products และ salesChannels')
      }
      state.products = data.products
      state.salesChannels = data.salesChannels
    },
    append(state, data) {
      if (!data?.product) throw badRequest('กรุณาระบุสินค้า')
      this.write(state, {
        products: [...state.products, data.product],
        salesChannels: data.salesChannels || state.salesChannels,
      })
    },
  },
  'harvest-forecasts': {
    read: (state) => state.harvestForecasts,
    write(state, data) {
      if (!Array.isArray(data)) throw badRequest('ข้อมูลรอบเก็บเกี่ยวต้องเป็นรายการ')
      state.harvestForecasts = data
    },
    append(state, record) {
      state.harvestForecasts = [...state.harvestForecasts, record]
    },
  },
  payables: {
    read: (state) => state.payables,
    write(state, data) {
      if (!Array.isArray(data)) throw badRequest('ข้อมูลเจ้าหนี้ต้องเป็นรายการ')
      state.payables = data
    },
    append(state, record) {
      state.payables = [...state.payables, record]
    },
  },
  refunds: {
    read: (state) => ({
      refundHistory: state.refundHistory,
      orders: state.orders,
    }),
    write(state, data) {
      if (!Array.isArray(data?.refundHistory) || !Array.isArray(data?.orders)) {
        throw badRequest('ข้อมูลคืนเงินต้องมี refundHistory และ orders')
      }
      state.refundHistory = data.refundHistory
      state.orders = data.orders
    },
    append(state, data) {
      if (!data?.refund || !Array.isArray(data.orders)) {
        throw badRequest('ข้อมูลคืนเงินต้องมี refund และ orders')
      }
      this.write(state, {
        refundHistory: [...state.refundHistory, data.refund],
        orders: data.orders,
      })
    },
  },
  'basket-movements': {
    read: (state) => state.basketMovements,
    write(state, data) {
      if (!Array.isArray(data)) throw badRequest('ประวัติตะกร้าต้องเป็นรายการ')
      state.basketMovements = data
    },
    append(state, record) {
      state.basketMovements = [...state.basketMovements, record]
    },
  },
  finance: {
    read: (state) => ({
      payables: state.payables,
      orders: state.orders,
      refundHistory: state.refundHistory,
      customers: state.customers,
    }),
    write(state, data) {
      for (const field of ['payables', 'orders', 'refundHistory', 'customers']) {
        if (!Array.isArray(data?.[field])) throw badRequest(`ข้อมูลบัญชีขาด ${field}`)
        state[field] = data[field]
      }
    },
  },
  settings: {
    read: (state) => ({
      masterData: state.masterData,
      stockThresholds: state.stockThresholds,
      salesChannels: state.salesChannels,
    }),
    write(state, data) {
      for (const field of ['masterData', 'stockThresholds', 'salesChannels']) {
        if (!(field in (data || {}))) throw badRequest(`ข้อมูลตั้งค่าขาด ${field}`)
        state[field] = data[field]
      }
    },
  },
}

const stateController = createFarmStateController(pool, orangeEvents)
const router = Router()
const adminModules = new Set([
  'products',
  'payables',
  'refunds',
  'finance',
  'harvest-forecasts',
  'settings',
])
const adminOnly = requireRole('admin')
const transferAccess = requireRole('admin', 'staff')
const warehouseAccess = requireRole('admin', 'staff')

function modulePermissions(path) {
  if (adminModules.has(path)) return [adminOnly]
  if (path === 'transfers') return [transferAccess]
  if (path === 'receiving-records' || path === 'outbound-records') return [warehouseAccess]
  return []
}

async function updateModule(request, response, next, module) {
  try {
    const snapshot = await getFarmStateSnapshot(pool)
    if (!Number.isSafeInteger(request.body?.revision) || request.body.revision < 1) {
      throw badRequest('revision ของข้อมูลไม่ถูกต้อง')
    }
    const nextState = structuredClone(snapshot.data)
    if (request.method === 'POST') {
      if (typeof module.append !== 'function' || !request.body?.data) {
        throw badRequest('โมดูลนี้ไม่รองรับการเพิ่มรายการแยก')
      }
      module.append(nextState, request.body.data)
    } else {
      module.write(nextState, request.body?.data)
    }

    const bridgeResponse = {
      status(statusCode) {
        this.statusCode = statusCode
        return this
      },
      json(payload) {
        if (this.statusCode >= 400) {
          return response.status(this.statusCode).json(payload)
        }
        return response.status(this.statusCode).json({
          revision: payload.revision,
          data: module.read(payload.data),
        })
      },
    }
    return await stateController.updateState(
      {
        ...request,
        body: { revision: request.body.revision, data: nextState },
      },
      bridgeResponse,
      next,
    )
  } catch (error) {
    return next(error)
  }
}

for (const [path, module] of Object.entries(modules)) {
  const permissions = modulePermissions(path)
  router.get(`/${path}`, ...permissions, async (_request, response, next) => {
    try {
      const snapshot = await getFarmStateSnapshot(pool)
      return response.status(200).json({
        revision: snapshot.revision,
        data: module.read(snapshot.data),
      })
    } catch (error) {
      return next(error)
    }
  })
  router.put(`/${path}`, ...permissions, (request, response, next) =>
    updateModule(request, response, next, module),
  )
  if (typeof module.append === 'function') {
    router.post(`/${path}`, ...permissions, (request, response, next) =>
      updateModule(request, response, next, module),
    )
  }
}

router.get('/sales', requireRole('admin'), async (_request, response, next) => {
  try {
    const { data } = await getFarmStateSnapshot(pool)
    return response.status(200).json(createCashBasisSalesReport(data))
  } catch (error) {
    return next(error)
  }
})

router.get('/audit', requireRole('admin'), async (_request, response, next) => {
  try {
    const [rows] = await pool.execute(
      `SELECT audit_id, actor_user_id, action, entity_type, entity_id, details, created_at
       FROM audit_logs ORDER BY created_at DESC LIMIT 1000`,
    )
    return response.status(200).json(rows)
  } catch (error) {
    return next(error)
  }
})

export default router
