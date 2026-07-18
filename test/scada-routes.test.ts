import type { FastifyInstance } from 'fastify'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildApp } from '../src/app.js'
import type { DatabasePools } from '../src/database.js'
import type { MachineRepositoryContract } from '../src/repositories/machine-repository.js'
import type { ScadaRepositoryContract } from '../src/repositories/scada-repository.js'

describe('SCADA API', () => {
  let app: FastifyInstance
  let repository: ScadaRepositoryContract

  beforeEach(async () => {
    repository = {
      getMachineStatuses: vi.fn().mockResolvedValue([]),
      getTotalProduction: vi.fn().mockResolvedValue(123),
      getHourlyProduction: vi.fn().mockResolvedValue([
        { HourScadaNO: 2026071808, WkcntrSum: 45 },
      ]),
    }
    const machineRepository: MachineRepositoryContract = {
      list: vi.fn().mockResolvedValue({ items: [], total: 0 }),
      findById: vi.fn().mockResolvedValue(null),
      create: vi.fn(),
      update: vi.fn(),
      deactivate: vi.fn().mockResolvedValue(false),
    }
    const pool = { query: vi.fn().mockResolvedValue([[]]) }
    app = await buildApp({
      corsOrigins: ['http://localhost:5173'],
      pools: { core: pool, scada: pool } as unknown as DatabasePools,
      machineRepository,
      scadaRepository: repository,
      logger: false,
    })
  })

  afterEach(async () => {
    await app.close()
  })

  it('返回指定区域和分钟的机台状态', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/api/scada/machines/status?scadaNo=202607181259&area=%E4%B8%80%E6%A5%BC',
    })
    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ data: [] })
    expect(repository.getMachineStatuses).toHaveBeenCalledWith(202607181259, '一楼')
  })

  it('返回时间范围内的区域总产量', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/api/scada/production/total?start=202607180800&end=202607182000&area=%E4%B8%80%E6%A5%BC',
    })
    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ data: { total: 123 } })
  })

  it('返回单台机台的小时产量', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/api/scada/machines/296/production/hourly?start=202607180800&end=202607182000',
    })
    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      data: [{ HourScadaNO: 2026071808, WkcntrSum: 45 }],
    })
    expect(repository.getHourlyProduction).toHaveBeenCalledWith(296, 202607180800, 202607182000)
  })

  it('拒绝无效的时间范围', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/api/scada/production/total?start=202607182000&end=202607180800&area=%E4%B8%80%E6%A5%BC',
    })
    expect(response.statusCode, response.body).toBe(400)
  })
})
