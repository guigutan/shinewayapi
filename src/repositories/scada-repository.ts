import type { Pool, RowDataPacket } from 'mysql2/promise'
import type { HourProduction, LedStatus, Machine, MachineStatus } from '../types.js'

interface MachineStatusRow extends RowDataPacket, Machine {
  ScadaID: number | null
  ScadaNO: number | null
  HourScadaNO: number | null
  WkcntrNum: number | null
  WkcntrCount: number | null
  OneToMany: number | null
  WkcntrSum: number | null
  LedStatus: number | null
  ItemString: string | null
  OtherMsg: string | null
  ScadaCreateTime: string | null
  MachineTypeIconUpdatedAt: string | null
  AreaMapRows: number | null
  AreaMapCols: number | null
  AreaGapX: number | null
  AreaGapY: number | null
  AreaEmptyRowHeight: number | null
  AreaEmptyColWidth: number | null
}

interface TotalRow extends RowDataPacket {
  total: number
}

interface HourProductionRow extends RowDataPacket {
  HourScadaNO: number
  WkcntrSum: number
}

export interface ScadaRepositoryContract {
  getMachineStatuses(scadaNo: number, area: string): Promise<MachineStatus[]>
  getTotalProduction(startScadaNo: number, endScadaNo: number, area: string): Promise<number>
  getHourlyProduction(machineId: number, startScadaNo: number, endScadaNo: number): Promise<HourProduction[]>
  getProductionTotals?(ranges: ProductionTotalRanges, area: string): Promise<ProductionTotals>
}

export interface ProductionTotalRanges {
  todayStart: number
  todayEnd: number
  lastStart: number
  lastEnd: number
  currentStart: number
  currentEnd: number
}

export interface ProductionTotals {
  today: number
  last: number
  current: number
}

interface ProductionTotalsRow extends RowDataPacket, ProductionTotals {}

const toLedStatus = (value: number | null): LedStatus => {
  if (value === 0 || value === 1 || value === 2 || value === 3) return value
  return -1
}

export class ScadaRepository implements ScadaRepositoryContract {
  private readonly pool: Pool

  public constructor(pool: Pool) {
    this.pool = pool
  }

  public async getMachineStatuses(scadaNo: number, area: string): Promise<MachineStatus[]> {
    const [rows] = await this.pool.execute<MachineStatusRow[]>(
      `SELECT
         m.*,
         DATE_FORMAT(mt.IconUpdatedAt, '%Y-%m-%d %H:%i:%s.%f') AS MachineTypeIconUpdatedAt,
         s.ScadaID,
         s.ScadaNO,
         s.HourScadaNO,
         s.WkcntrNum,
         s.WkcntrCount,
         s.OneToMany,
         s.WkcntrSum,
         s.LedStatus,
         s.ItemString,
         s.OtherMsg,
         s.CreateTime AS ScadaCreateTime,
         a.MapRows AS AreaMapRows,
         a.MapCols AS AreaMapCols,
         a.GapX AS AreaGapX,
         a.GapY AS AreaGapY,
         a.EmptyRowHeight AS AreaEmptyRowHeight,
         a.EmptyColWidth AS AreaEmptyColWidth
       FROM t_machine AS m
       LEFT JOIN t_machine_type AS mt ON mt.Stype = m.Stype AND mt.Status = 1
       LEFT JOIN t_area AS a ON a.AreaName = m.Area AND a.Status = 1
       LEFT JOIN t_scadadata AS s
         ON s.MachineID = m.MachineID
        AND s.ScadaNO = ?
       WHERE m.Area = ?
         AND m.Status = 1
       ORDER BY COALESCE(m.OrderBy, 0), m.MachineID`,
      [scadaNo, area],
    )

    return rows.map((row) => {
      const machine: Machine = {
        MachineID: row.MachineID,
        MachineNO: row.MachineNO,
        MacAddr: row.MacAddr,
        ShortName: row.ShortName,
        FullName: row.FullName,
        Brand: row.Brand,
        Model: row.Model,
        Detail: row.Detail,
        Area: row.Area,
        Stype: row.Stype,
        OutDate: row.OutDate,
        Status: row.Status,
        IpAddr: row.IpAddr,
        PortNum: row.PortNum,
        OrderBy: row.OrderBy,
        trCount: row.AreaMapRows ?? row.trCount,
        tdCount: row.AreaMapCols ?? row.tdCount,
        GapX: row.AreaGapX ?? 12,
        GapY: row.AreaGapY ?? 12,
        EmptyRowHeight: row.AreaEmptyRowHeight ?? 24,
        EmptyColWidth: row.AreaEmptyColWidth ?? 24,
        rowIndex: row.rowIndex,
        colIndex: row.colIndex,
        tempItem: row.tempItem,
        tempOneToMany: row.tempOneToMany,
        CreateUser: row.CreateUser,
        CreateTime: row.CreateTime,
        UpdateUser: row.UpdateUser,
        UpdateTime: row.UpdateTime,
        MachineTypeIconUrl: row.MachineTypeIconUpdatedAt
          ? `/api/machine-types/${encodeURIComponent(row.Stype)}/icon?v=${encodeURIComponent(row.MachineTypeIconUpdatedAt)}`
          : null,
      }

      return {
        ScadaID: row.ScadaID,
        ScadaNO: row.ScadaNO ?? scadaNo,
        HourScadaNO: row.HourScadaNO,
        WkcntrNum: row.WkcntrNum ?? 0,
        WkcntrCount: row.WkcntrCount ?? 0,
        OneToMany: row.OneToMany ?? 1,
        WkcntrSum: row.WkcntrSum ?? 0,
        LedStatus: toLedStatus(row.LedStatus),
        ItemString: row.ItemString ?? '',
        OtherMsg: row.OtherMsg,
        CreateTime: row.ScadaCreateTime ?? row.CreateTime,
        MachineID: machine,
      }
    })
  }

  public async getTotalProduction(startScadaNo: number, endScadaNo: number, area: string): Promise<number> {
    const [rows] = await this.pool.execute<TotalRow[]>(
      `SELECT COALESCE(SUM(s.WkcntrSum), 0) AS total
         FROM t_scadadata AS s FORCE INDEX (idx_scadano_area_hour)
         INNER JOIN t_machine AS m ON m.MachineID = s.MachineID
        WHERE s.ScadaNO >= ?
          AND s.ScadaNO < ?
          AND s.WkcntrSum > 0
          AND m.Area = ?`,
      [startScadaNo, endScadaNo, area],
    )
    return rows[0]?.total ?? 0
  }

  public async getProductionTotals(ranges: ProductionTotalRanges, area: string): Promise<ProductionTotals> {
    const minimum = Math.min(ranges.todayStart, ranges.lastStart, ranges.currentStart)
    const maximum = Math.max(ranges.todayEnd, ranges.lastEnd, ranges.currentEnd)
    const [rows] = await this.pool.execute<ProductionTotalsRow[]>(
      `SELECT
         COALESCE(SUM(CASE WHEN s.ScadaNO >= ? AND s.ScadaNO < ? THEN s.WkcntrSum ELSE 0 END), 0) AS today,
         COALESCE(SUM(CASE WHEN s.ScadaNO >= ? AND s.ScadaNO < ? THEN s.WkcntrSum ELSE 0 END), 0) AS last,
         COALESCE(SUM(CASE WHEN s.ScadaNO >= ? AND s.ScadaNO < ? THEN s.WkcntrSum ELSE 0 END), 0) AS current
       FROM t_scadadata AS s FORCE INDEX (idx_scadano_area_hour)
       INNER JOIN t_machine AS m ON m.MachineID = s.MachineID
       WHERE s.ScadaNO >= ?
         AND s.ScadaNO < ?
         AND s.WkcntrSum > 0
         AND m.Area = ?`,
      [
        ranges.todayStart, ranges.todayEnd,
        ranges.lastStart, ranges.lastEnd,
        ranges.currentStart, ranges.currentEnd,
        minimum, maximum, area,
      ],
    )
    return rows[0] ?? { today: 0, last: 0, current: 0 }
  }

  public async getHourlyProduction(
    machineId: number,
    startScadaNo: number,
    endScadaNo: number,
  ): Promise<HourProduction[]> {
    const [rows] = await this.pool.execute<HourProductionRow[]>(
      `SELECT HourScadaNO, COALESCE(SUM(WkcntrSum), 0) AS WkcntrSum
         FROM t_scadadata
        WHERE ScadaNO >= ?
          AND ScadaNO < ?
          AND WkcntrSum > 0
          AND MachineID = ?
        GROUP BY HourScadaNO
        ORDER BY HourScadaNO`,
      [startScadaNo, endScadaNo, machineId],
    )
    return rows.map((row) => ({
      HourScadaNO: row.HourScadaNO,
      WkcntrSum: row.WkcntrSum,
    }))
  }
}
