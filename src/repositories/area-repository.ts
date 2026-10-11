import type { Pool, ResultSetHeader, RowDataPacket } from 'mysql2/promise'

export interface Area {
  AreaID: number
  AreaName: string
  MapRows: number
  MapCols: number
  GapX: number
  GapY: number
  EmptyRowHeight: number
  EmptyColWidth: number
  OrderBy: number
  Status: number
  MachineCount: number
  CreateUser: string | null
  CreateTime: string
  UpdateUser: string | null
  UpdateTime: string
}

export interface AreaMutation {
  AreaName: string
  MapRows: number
  MapCols: number
  GapX: number
  GapY: number
  EmptyRowHeight: number
  EmptyColWidth: number
  OrderBy: number
  Status: number
  operator: string
}

interface AreaRow extends RowDataPacket {
  AreaID: number
  AreaName: string
  MapRows: number
  MapCols: number
  GapX: number
  GapY: number
  EmptyRowHeight: number
  EmptyColWidth: number
  OrderBy: number
  Status: number
  MachineCount: number
  CreateUser: string | null
  CreateTime: string
  UpdateUser: string | null
  UpdateTime: string
}

export interface AreaRepositoryContract {
  list(activeOnly: boolean): Promise<Area[]>
  findById(areaId: number): Promise<Area | null>
  findByName(areaName: string): Promise<Area | null>
  create(input: AreaMutation): Promise<Area>
  update(areaId: number, input: AreaMutation): Promise<Area | null>
  deactivate(areaId: number, operator: string): Promise<boolean>
}

export class AreaRepository implements AreaRepositoryContract {
  private readonly pool: Pool

  public constructor(pool: Pool) {
    this.pool = pool
  }

  public async list(activeOnly: boolean): Promise<Area[]> {
    const [rows] = await this.pool.execute<AreaRow[]>(
      `SELECT a.AreaID, a.AreaName, a.MapRows, a.MapCols, a.GapX, a.GapY, a.EmptyRowHeight, a.EmptyColWidth,
              a.OrderBy, a.Status,
              (SELECT COUNT(*) FROM t_machine m WHERE m.Area = a.AreaName AND m.Status = 1) AS MachineCount,
              a.CreateUser,
              DATE_FORMAT(a.CreateTime, '%Y-%m-%d %H:%i:%s') AS CreateTime,
              a.UpdateUser,
              DATE_FORMAT(a.UpdateTime, '%Y-%m-%d %H:%i:%s') AS UpdateTime
         FROM t_area AS a
        ${activeOnly ? 'WHERE a.Status = 1' : ''}
        ORDER BY COALESCE(a.OrderBy, 0), a.AreaID`,
    )
    return rows
  }

  public async findById(areaId: number): Promise<Area | null> {
    const [rows] = await this.pool.execute<AreaRow[]>(
      `SELECT a.AreaID, a.AreaName, a.MapRows, a.MapCols, a.GapX, a.GapY, a.EmptyRowHeight, a.EmptyColWidth,
              a.OrderBy, a.Status,
              (SELECT COUNT(*) FROM t_machine m WHERE m.Area = a.AreaName AND m.Status = 1) AS MachineCount,
              a.CreateUser,
              DATE_FORMAT(a.CreateTime, '%Y-%m-%d %H:%i:%s') AS CreateTime,
              a.UpdateUser,
              DATE_FORMAT(a.UpdateTime, '%Y-%m-%d %H:%i:%s') AS UpdateTime
         FROM t_area AS a WHERE a.AreaID = ? LIMIT 1`,
      [areaId],
    )
    return rows[0] ?? null
  }

  public async findByName(areaName: string): Promise<Area | null> {
    const [rows] = await this.pool.execute<AreaRow[]>(
      'SELECT AreaID, AreaName, MapRows, MapCols, GapX, GapY, EmptyRowHeight, EmptyColWidth, OrderBy, Status, 0 AS MachineCount, NULL AS CreateUser, NOW() AS CreateTime, NULL AS UpdateUser, NOW() AS UpdateTime FROM t_area WHERE AreaName = ? LIMIT 1',
      [areaName],
    )
    return (rows[0] as unknown as Area | undefined) ?? null
  }

  public async create(input: AreaMutation): Promise<Area> {
    const [result] = await this.pool.execute<ResultSetHeader>(
      `INSERT INTO t_area (AreaName, MapRows, MapCols, GapX, GapY, EmptyRowHeight, EmptyColWidth, OrderBy, Status, CreateUser, UpdateUser)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [input.AreaName, input.MapRows, input.MapCols, input.GapX, input.GapY, input.EmptyRowHeight, input.EmptyColWidth, input.OrderBy, input.Status, input.operator, input.operator],
    )
    const area = await this.findById(result.insertId)
    if (!area) throw new Error('Created area could not be loaded')
    return area
  }

  public async update(areaId: number, input: AreaMutation): Promise<Area | null> {
    // 区域改名时同步机台上的区域名
    const before = await this.findById(areaId)
    if (!before) return null
    const [result] = await this.pool.execute<ResultSetHeader>(
      `UPDATE t_area SET AreaName = ?, MapRows = ?, MapCols = ?, GapX = ?, GapY = ?,
         EmptyRowHeight = ?, EmptyColWidth = ?, OrderBy = ?, Status = ?, UpdateUser = ?
       WHERE AreaID = ?`,
      [input.AreaName, input.MapRows, input.MapCols, input.GapX, input.GapY, input.EmptyRowHeight, input.EmptyColWidth, input.OrderBy, input.Status, input.operator, areaId],
    )
    if (result.affectedRows === 0) return null
    if (before.AreaName !== input.AreaName) {
      await this.pool.execute(
        'UPDATE t_machine SET Area = ?, UpdateUser = ? WHERE Area = ?',
        [input.AreaName, input.operator, before.AreaName],
      )
    }
    return this.findById(areaId)
  }

  public async deactivate(areaId: number, operator: string): Promise<boolean> {
    const [result] = await this.pool.execute<ResultSetHeader>(
      'UPDATE t_area SET Status = 0, UpdateUser = ? WHERE AreaID = ?',
      [operator, areaId],
    )
    return result.affectedRows > 0
  }
}
