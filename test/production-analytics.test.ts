import { describe, expect, it, vi } from 'vitest'
import { ProductionAnalyticsRepository } from '../src/repositories/production-analytics.js'

describe('ProductionAnalyticsRepository', () => {
  it('splits standard and actual production by the active schedule', async () => {
    const execute = vi.fn()
      .mockResolvedValueOnce([[{ MachineID: 1, MachineNO: 'C1', ShortName: 'C1' }]])
      .mockResolvedValueOnce([[
        { ScheduleID: 1, MachineID: 1, ProductID: 10, StartTime: '2026-08-23 08:00:00', Note: null },
        { ScheduleID: 2, MachineID: 1, ProductID: null, StartTime: '2026-08-23 09:00:00', Note: null },
      ]])
      .mockResolvedValueOnce([[
        { MachineID: 1, ScadaNO: 202608230800, Actual: 2 },
        { MachineID: 1, ScadaNO: 202608230830, Actual: 3 },
        { MachineID: 1, ScadaNO: 202608230900, Actual: 4 },
      ]])
    const query = vi.fn().mockResolvedValue([[
      { ProductID: 10, ProductCode: 'A', ProductName: '产品A', ShortName: null, Specification: null, CycleSeconds: 60, Cavities: 3, Status: 1 },
    ]])
    const repository = new ProductionAnalyticsRepository({ execute, query } as never)
    const range = { start: 202608230800, end: 202608231000 }
    const report = await repository.getReport({ dimension: 'product', area: '一楼', today: range, last: range, current: range, hourly: range })

    expect(report.rows.find(item => item.id === '10')?.today).toEqual({ standard: 180, actual: 5, rate: 2.78 })
    expect(report.rows.find(item => item.id === 'unplanned')?.today).toEqual({ standard: 0, actual: 4, rate: null })
    expect(report.totals.today).toEqual({ standard: 180, actual: 9, rate: 5 })
  })

  it('finds output without an active product during the last hour', async () => {
    const execute = vi.fn()
      .mockResolvedValueOnce([[
        { MachineID: 1, MachineNO: 'C1', ShortName: 'C1' },
        { MachineID: 2, MachineNO: 'C2', ShortName: 'C2' },
      ]])
      .mockResolvedValueOnce([[
        { ScheduleID: 1, MachineID: 1, ProductID: 10, StartTime: '2026-08-23 08:00:00', Note: null },
        { ScheduleID: 2, MachineID: 1, ProductID: null, StartTime: '2026-08-23 09:30:00', Note: null },
        { ScheduleID: 3, MachineID: 2, ProductID: 10, StartTime: '2026-08-23 08:00:00', Note: null },
      ]])
      .mockResolvedValueOnce([[
        { MachineID: 1, ScadaNO: 202608230915, Actual: 2 },
        { MachineID: 1, ScadaNO: 202608230945, Actual: 3 },
        { MachineID: 2, ScadaNO: 202608230950, Actual: 4 },
      ]])
    const query = vi.fn().mockResolvedValue([[]])
    const repository = new ProductionAnalyticsRepository({ execute, query } as never)

    await expect(repository.getUnplannedMachinesLastHour('一楼', 202608231000)).resolves.toEqual(['C1'])
    expect(execute.mock.calls[2]?.[1]).toEqual([1, 2, 202608230901, 202608231001])
  })
})
