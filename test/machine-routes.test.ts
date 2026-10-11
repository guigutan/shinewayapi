import type { FastifyInstance } from 'fastify'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildApp } from '../src/app.js'
import type { DatabasePools } from '../src/database.js'
import type { MachineRepositoryContract } from '../src/repositories/machine-repository.js'
import type { ScadaRepositoryContract } from '../src/repositories/scada-repository.js'

const machine = {
  MachineID: 1,
  MachineNO: 'CNC-001',
  ShortName: '一号机',
  FullName: null,
  Brand: null,
  Model: null,
  Detail: null,
  Area: '一楼',
  Stype: 'CNC',
  OutDate: null,
  Status: 1,
  MacAddr: null,
  IpAddr: '192.168.100.101',
  PortNum: 8193,
  OrderBy: 1,
  trCount: 0,
  tdCount: 0,
  rowIndex: 0,
  colIndex: 0,
  tempItem: null,
  tempOneToMany: 1,
  CreateUser: 'shinewayit',
  CreateTime: '2026-07-18 12:00:00',
  UpdateUser: 'shinewayit',
  UpdateTime: '2026-07-18 12:00:00',
}

describe('Machine admin API', () => {
  let app: FastifyInstance
  let repository: MachineRepositoryContract

  beforeEach(async () => {
    repository = {
      list: vi.fn().mockResolvedValue({ items: [machine], total: 1 }),
      findById: vi.fn().mockResolvedValue(machine),
      create: vi.fn().mockResolvedValue(machine),
      update: vi.fn().mockResolvedValue(machine),
      deactivate: vi.fn().mockResolvedValue(true),
    }
    const scadaRepository: ScadaRepositoryContract = {
      getMachineStatuses: vi.fn().mockResolvedValue([]),
      getTotalProduction: vi.fn().mockResolvedValue(0),
      getHourlyProduction: vi.fn().mockResolvedValue([]),
    }
    const pool = {
      query: vi.fn().mockResolvedValue([[]]),
      execute: vi.fn(async (sql: string) => sql.includes('t_auth_session')
        ? [[{ UserID: 1, UserNO: 'admin', UserName: '管理员' }]]
        : [[{ CanView: 1, CanEdit: 1 }]]),
    }
    app = await buildApp({
      corsOrigins: ['http://localhost:5174'],
      pools: { core: pool, scada: pool } as unknown as DatabasePools,
      machineRepository: repository,
      scadaRepository,
      logger: false,
    })
  })

  afterEach(async () => app.close())

  it('lists machines with pagination', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/api/admin/machines?page=1&pageSize=20&status=1',
      headers: { authorization: 'Bearer test' },
    })
    expect(response.statusCode).toBe(200)
    expect(response.json().meta.total).toBe(1)
  })

  it('creates a machine', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/admin/machines',
      headers: { authorization: 'Bearer test' },
      payload: { MachineNO: 'CNC-001', Area: '一楼', Stype: 'CNC' },
    })
    expect(response.statusCode, response.body).toBe(201)
    expect(repository.create).toHaveBeenCalledOnce()
  })

  it('soft-deactivates a machine', async () => {
    const response = await app.inject({
      method: 'DELETE',
      url: '/api/admin/machines/1',
      headers: { authorization: 'Bearer test' },
      payload: { operator: 'shinewayit' },
    })
    expect(response.statusCode).toBe(204)
    expect(repository.deactivate).toHaveBeenCalledWith(1, 'shinewayit')
  })
})
