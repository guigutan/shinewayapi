import type { Pool, ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import type { MachineType } from '../types.js'

interface MachineTypeRow extends RowDataPacket {
  Stype: string
  DisplayName: string
  Status: number
  OrderBy: number
  MachineCount: number
  IconMime: string | null
  IconUpdatedAt: string | null
  CreateTime: string
  UpdateTime: string
}

interface IconRow extends RowDataPacket {
  IconData: Buffer
  IconMime: string
  IconUpdatedAt: string
}

export interface MachineTypeMutation {
  Stype: string
  DisplayName: string
  Status: number
  OrderBy: number
}

export interface MachineTypeIconMutation {
  mime: string
  data: Buffer
}

export interface MachineTypeIcon {
  data: Buffer
  mime: string
  updatedAt: string
}

export interface MachineTypeRepositoryContract {
  list(activeOnly?: boolean): Promise<MachineType[]>
  create(input: MachineTypeMutation): Promise<MachineType>
  update(stype: string, input: Omit<MachineTypeMutation, 'Stype'>): Promise<MachineType | null>
  deactivate(stype: string): Promise<boolean>
  updateIcon(stype: string, icon: MachineTypeIconMutation): Promise<MachineType | null>
  getIcon(stype: string): Promise<MachineTypeIcon | null>
}

const toMachineType = (row: MachineTypeRow): MachineType => {
  const version = row.IconUpdatedAt ? encodeURIComponent(row.IconUpdatedAt) : null
  return {
    ...row,
    IconUrl: version ? `/api/machine-types/${encodeURIComponent(row.Stype)}/icon?v=${version}` : null,
  }
}

export class MachineTypeRepository implements MachineTypeRepositoryContract {
  private readonly pool: Pool

  public constructor(pool: Pool) {
    this.pool = pool
  }

  public async list(activeOnly = false): Promise<MachineType[]> {
    const [rows] = await this.pool.execute<MachineTypeRow[]>(
      `SELECT mt.Stype, mt.DisplayName, mt.Status, mt.OrderBy, mt.IconMime,
              DATE_FORMAT(mt.IconUpdatedAt, '%Y-%m-%d %H:%i:%s.%f') AS IconUpdatedAt,
              mt.CreateTime, mt.UpdateTime, COUNT(m.MachineID) AS MachineCount
         FROM t_machine_type AS mt
         LEFT JOIN t_machine AS m ON m.Stype = mt.Stype
        ${activeOnly ? 'WHERE mt.Status = 1' : ''}
        GROUP BY mt.Stype, mt.DisplayName, mt.Status, mt.OrderBy, mt.IconMime,
                 mt.IconUpdatedAt, mt.CreateTime, mt.UpdateTime
        ORDER BY mt.OrderBy, mt.Stype`,
    )
    return rows.map(toMachineType)
  }

  private async find(stype: string): Promise<MachineType | null> {
    const rows = await this.list()
    return rows.find((row) => row.Stype === stype) ?? null
  }

  public async create(input: MachineTypeMutation): Promise<MachineType> {
    await this.pool.execute(
      `INSERT INTO t_machine_type (Stype, DisplayName, Status, OrderBy)
       VALUES (?, ?, ?, ?)`,
      [input.Stype, input.DisplayName, input.Status, input.OrderBy],
    )
    const result = await this.find(input.Stype)
    if (!result) throw new Error('Created machine type could not be loaded')
    return result
  }

  public async update(stype: string, input: Omit<MachineTypeMutation, 'Stype'>): Promise<MachineType | null> {
    const [result] = await this.pool.execute<ResultSetHeader>(
      `UPDATE t_machine_type
          SET DisplayName = ?, Status = ?, OrderBy = ?
        WHERE Stype = ?`,
      [input.DisplayName, input.Status, input.OrderBy, stype],
    )
    if (result.affectedRows === 0) return null
    return this.find(stype)
  }

  public async deactivate(stype: string): Promise<boolean> {
    const [result] = await this.pool.execute<ResultSetHeader>(
      'UPDATE t_machine_type SET Status = 0 WHERE Stype = ?',
      [stype],
    )
    return result.affectedRows > 0
  }

  public async updateIcon(stype: string, icon: MachineTypeIconMutation): Promise<MachineType | null> {
    const [result] = await this.pool.execute<ResultSetHeader>(
      `UPDATE t_machine_type
          SET IconData = ?, IconMime = ?, IconUpdatedAt = CURRENT_TIMESTAMP(6)
        WHERE Stype = ?`,
      [icon.data, icon.mime, stype],
    )
    if (result.affectedRows === 0) return null
    return this.find(stype)
  }

  public async getIcon(stype: string): Promise<MachineTypeIcon | null> {
    const [rows] = await this.pool.execute<IconRow[]>(
      `SELECT IconData, IconMime,
              DATE_FORMAT(IconUpdatedAt, '%Y-%m-%d %H:%i:%s.%f') AS IconUpdatedAt
         FROM t_machine_type
        WHERE Stype = ? AND IconData IS NOT NULL
        LIMIT 1`,
      [stype],
    )
    const row = rows[0]
    return row ? { data: row.IconData, mime: row.IconMime, updatedAt: row.IconUpdatedAt } : null
  }
}
