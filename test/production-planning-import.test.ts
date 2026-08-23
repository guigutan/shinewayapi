import Fastify, { type FastifyInstance } from 'fastify'
import type { Pool } from 'mysql2/promise'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { productionPlanningRoutes } from '../src/routes/production-planning.js'

const authorizedCorePool = () => ({
  execute: vi.fn(async (sql: string) => sql.includes('t_auth_session')
    ? [[{ UserID: 1, UserNO: 'admin', UserName: '管理员' }]]
    : [[{ CanView: 1, CanEdit: 1 }]]),
}) as unknown as Pool

describe('production planning imports', () => {
  let app: FastifyInstance
  afterEach(async () => { await app?.close() })

  it('imports products by product code in one transaction', async () => {
    const connection = {
      beginTransaction: vi.fn(), commit: vi.fn(), rollback: vi.fn(), release: vi.fn(),
      query: vi.fn().mockResolvedValue([[{ ProductID: 10, ProductCode: 'A001' }]]),
      execute: vi.fn()
        .mockResolvedValueOnce([{ affectedRows: 1 }])
        .mockResolvedValueOnce([{ insertId: 11, affectedRows: 1 }]),
    }
    app = Fastify({ logger: false })
    await app.register(productionPlanningRoutes, { corePool: authorizedCorePool(), scadaPool: { getConnection: vi.fn().mockResolvedValue(connection) } as unknown as Pool })
    const response = await app.inject({ method: 'POST', url: '/products/import', headers: { authorization: 'Bearer test' }, payload: { rows: [
      { ProductCode: 'A001', ProductName: '产品A', CycleSeconds: 60, Cavities: 1, Status: 1 },
      { ProductCode: 'B001', ProductName: '产品B', CycleSeconds: 30, Cavities: 2, Status: 1 },
    ] } })
    expect(response.statusCode, response.body).toBe(200)
    expect(response.json()).toEqual({ data: { total: 2, inserted: 1, updated: 1 } })
    expect(connection.beginTransaction).toHaveBeenCalledOnce()
    expect(connection.commit).toHaveBeenCalledOnce()
    expect(connection.release).toHaveBeenCalledOnce()
  })

  it('imports schedules by machine and start time and supports an empty product', async () => {
    const connection = {
      beginTransaction: vi.fn(), commit: vi.fn(), rollback: vi.fn(), release: vi.fn(),
      query: vi.fn()
        .mockResolvedValueOnce([[{ MachineID: 1, MachineNO: 'C1' }]])
        .mockResolvedValueOnce([[{ ProductID: 10, ProductCode: 'A001' }]]),
      execute: vi.fn()
        .mockResolvedValueOnce([[{ ScheduleID: 20 }]])
        .mockResolvedValueOnce([{ affectedRows: 1 }])
        .mockResolvedValueOnce([[]])
        .mockResolvedValueOnce([{ insertId: 21, affectedRows: 1 }]),
    }
    app = Fastify({ logger: false })
    await app.register(productionPlanningRoutes, { corePool: authorizedCorePool(), scadaPool: { getConnection: vi.fn().mockResolvedValue(connection) } as unknown as Pool })
    const response = await app.inject({ method: 'POST', url: '/schedules/import', headers: { authorization: 'Bearer test' }, payload: { rows: [
      { MachineNO: 'C1', ProductCode: 'A001', StartTime: '2026-08-24 08:00:00', Note: '更新' },
      { MachineNO: 'C1', ProductCode: null, StartTime: '2026-08-24 20:00:00', Note: '停产' },
    ] } })
    expect(response.statusCode, response.body).toBe(200)
    expect(response.json()).toEqual({ data: { total: 2, inserted: 1, updated: 1 } })
    expect(connection.commit).toHaveBeenCalledOnce()
    expect(connection.release).toHaveBeenCalledOnce()
  })
})
