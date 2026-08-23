import type { Pool, ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import type { Machine } from '../types.js'

export interface MachineListQuery {
  page: number
  pageSize: number
  search?: string | undefined
  area?: string | undefined
  status?: number | undefined
}

export interface MachineMutation {
  MachineNO: string
  ShortName: string | null
  FullName: string | null
  Brand: string | null
  Model: string | null
  Detail: string | null
  Area: string
  Stype: string
  OutDate: string | null
  Status: number
  MacAddr: string | null
  IpAddr: string | null
  PortNum: number | null
  OrderBy: number
  trCount: number
  tdCount: number
  rowIndex: number
  colIndex: number
  tempItem: string | null
  tempOneToMany: number
  operator: string
}

export interface MachineListResult {
  items: Machine[]
  total: number
}

interface CountRow extends RowDataPacket {
  total: number
}

interface MachineRow extends RowDataPacket, Machine {}

export interface MachineRepositoryContract {
  list(query: MachineListQuery): Promise<MachineListResult>
  findById(machineId: number): Promise<Machine | null>
  create(input: MachineMutation): Promise<Machine>
  update(machineId: number, input: MachineMutation): Promise<Machine | null>
  deactivate(machineId: number, operator: string): Promise<boolean>
}

const machineColumns = `MachineID, MachineNO, ShortName, FullName, Brand, Model,
  Detail, Area, Stype, OutDate, Status, MacAddr, IpAddr, PortNum, OrderBy,
  trCount, tdCount, rowIndex, colIndex, tempItem, tempOneToMany,
  CreateUser, CreateTime, UpdateUser, UpdateTime`

const mutationValues = (input: MachineMutation): Array<string | number | null> => [
  input.MachineNO,
  input.ShortName,
  input.FullName,
  input.Brand,
  input.Model,
  input.Detail,
  input.Area,
  input.Stype,
  input.OutDate,
  input.Status,
  input.MacAddr,
  input.IpAddr,
  input.PortNum,
  input.OrderBy,
  input.trCount,
  input.tdCount,
  input.rowIndex,
  input.colIndex,
  input.tempItem,
  input.tempOneToMany,
]

export class MachineRepository implements MachineRepositoryContract {
  private readonly pool: Pool

  public constructor(pool: Pool) {
    this.pool = pool
  }

  public async list(query: MachineListQuery): Promise<MachineListResult> {
    const conditions: string[] = ['1 = 1']
    const params: Array<string | number | null> = []

    if (query.search) {
      conditions.push('(MachineNO LIKE ? OR ShortName LIKE ? OR FullName LIKE ? OR IpAddr LIKE ?)')
      const value = `%${query.search}%`
      params.push(value, value, value, value)
    }
    if (query.area) {
      conditions.push('Area = ?')
      params.push(query.area)
    }
    if (query.status !== undefined) {
      conditions.push('Status = ?')
      params.push(query.status)
    }

    const where = conditions.join(' AND ')
    const [countRows] = await this.pool.execute<CountRow[]>(
      `SELECT COUNT(*) AS total FROM t_machine WHERE ${where}`,
      params,
    )
    const offset = (query.page - 1) * query.pageSize
    const [items] = await this.pool.execute<MachineRow[]>(
      `SELECT ${machineColumns}
         FROM t_machine
        WHERE ${where}
        ORDER BY COALESCE(OrderBy, 0), MachineID
        LIMIT ? OFFSET ?`,
      [...params, query.pageSize, offset],
    )

    return { items, total: countRows[0]?.total ?? 0 }
  }

  public async findById(machineId: number): Promise<Machine | null> {
    const [rows] = await this.pool.execute<MachineRow[]>(
      `SELECT ${machineColumns} FROM t_machine WHERE MachineID = ? LIMIT 1`,
      [machineId],
    )
    return rows[0] ?? null
  }

  public async create(input: MachineMutation): Promise<Machine> {
    await this.assertLayoutPosition(input)
    const [result] = await this.pool.execute<ResultSetHeader>(
      `INSERT INTO t_machine (
         MachineNO, ShortName, FullName, Brand, Model, Detail, Area, Stype,
         OutDate, Status, MacAddr, IpAddr, PortNum, OrderBy, trCount, tdCount,
         rowIndex, colIndex, tempItem, tempOneToMany, CreateUser, UpdateUser
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [...mutationValues(input), input.operator, input.operator],
    )
    if (input.trCount > 0 && input.tdCount > 0) {
      await this.pool.execute(
        'UPDATE t_machine SET trCount=?,tdCount=? WHERE Area=? AND Status=1 AND MachineID<>?',
        [input.trCount, input.tdCount, input.Area, result.insertId],
      )
    }
    const machine = await this.findById(result.insertId)
    if (!machine) throw new Error('Created machine could not be loaded')
    return machine
  }

  public async update(machineId: number, input: MachineMutation): Promise<Machine | null> {
    await this.assertLayoutPosition(input, machineId)
    const [result] = await this.pool.execute<ResultSetHeader>(
      `UPDATE t_machine SET
         MachineNO = ?, ShortName = ?, FullName = ?, Brand = ?, Model = ?,
         Detail = ?, Area = ?, Stype = ?, OutDate = ?, Status = ?, MacAddr = ?,
         IpAddr = ?, PortNum = ?, OrderBy = ?, trCount = ?, tdCount = ?,
         rowIndex = ?, colIndex = ?, tempItem = ?, tempOneToMany = ?, UpdateUser = ?
       WHERE MachineID = ?`,
      [...mutationValues(input), input.operator, machineId],
    )
    if (result.affectedRows === 0) return null
    if (input.trCount > 0 && input.tdCount > 0) {
      await this.pool.execute(
        'UPDATE t_machine SET trCount=?,tdCount=? WHERE Area=? AND Status=1 AND MachineID<>?',
        [input.trCount, input.tdCount, input.Area, machineId],
      )
    }
    return this.findById(machineId)
  }

  private async assertLayoutPosition(input: MachineMutation, machineId = 0): Promise<void> {
    if (input.rowIndex > input.trCount || input.colIndex > input.tdCount) {
      const error = new Error('机台所在行或所在列超出分布图范围') as Error & { code: string }
      error.code = 'LAYOUT_POSITION_INVALID'
      throw error
    }
    if (input.rowIndex === 0 || input.colIndex === 0) return
    const [rows] = await this.pool.execute<RowDataPacket[]>(
      'SELECT MachineNO FROM t_machine WHERE Area=? AND rowIndex=? AND colIndex=? AND Status=1 AND MachineID<>? LIMIT 1',
      [input.Area, input.rowIndex, input.colIndex, machineId],
    )
    if (rows[0]) {
      const error = new Error(`该位置已被机台 ${String(rows[0]['MachineNO'])} 使用`) as Error & { code: string }
      error.code = 'LAYOUT_POSITION_DUPLICATE'
      throw error
    }
  }

  public async deactivate(machineId: number, operator: string): Promise<boolean> {
    const [result] = await this.pool.execute<ResultSetHeader>(
      'UPDATE t_machine SET Status = 0, UpdateUser = ? WHERE MachineID = ?',
      [operator, machineId],
    )
    return result.affectedRows > 0
  }
}
