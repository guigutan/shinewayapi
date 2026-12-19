export class AreaRepository {
    pool;
    constructor(pool) {
        this.pool = pool;
    }
    async list(activeOnly) {
        const [rows] = await this.pool.execute(`SELECT a.AreaID, a.AreaName, a.MapRows, a.MapCols, a.GapX, a.GapY, a.EmptyRowHeight, a.EmptyColWidth,
              a.OrderBy, a.Status,
              (SELECT COUNT(*) FROM t_machine m WHERE m.Area = a.AreaName AND m.Status = 1) AS MachineCount,
              a.CreateUser,
              DATE_FORMAT(a.CreateTime, '%Y-%m-%d %H:%i:%s') AS CreateTime,
              a.UpdateUser,
              DATE_FORMAT(a.UpdateTime, '%Y-%m-%d %H:%i:%s') AS UpdateTime
         FROM t_area AS a
        ${activeOnly ? 'WHERE a.Status = 1' : ''}
        ORDER BY COALESCE(a.OrderBy, 0), a.AreaID`);
        return rows;
    }
    async findById(areaId) {
        const [rows] = await this.pool.execute(`SELECT a.AreaID, a.AreaName, a.MapRows, a.MapCols, a.GapX, a.GapY, a.EmptyRowHeight, a.EmptyColWidth,
              a.OrderBy, a.Status,
              (SELECT COUNT(*) FROM t_machine m WHERE m.Area = a.AreaName AND m.Status = 1) AS MachineCount,
              a.CreateUser,
              DATE_FORMAT(a.CreateTime, '%Y-%m-%d %H:%i:%s') AS CreateTime,
              a.UpdateUser,
              DATE_FORMAT(a.UpdateTime, '%Y-%m-%d %H:%i:%s') AS UpdateTime
         FROM t_area AS a WHERE a.AreaID = ? LIMIT 1`, [areaId]);
        return rows[0] ?? null;
    }
    async findByName(areaName) {
        const [rows] = await this.pool.execute('SELECT AreaID, AreaName, MapRows, MapCols, GapX, GapY, EmptyRowHeight, EmptyColWidth, OrderBy, Status, 0 AS MachineCount, NULL AS CreateUser, NOW() AS CreateTime, NULL AS UpdateUser, NOW() AS UpdateTime FROM t_area WHERE AreaName = ? LIMIT 1', [areaName]);
        return rows[0] ?? null;
    }
    async create(input) {
        const [result] = await this.pool.execute(`INSERT INTO t_area (AreaName, MapRows, MapCols, GapX, GapY, EmptyRowHeight, EmptyColWidth, OrderBy, Status, CreateUser, UpdateUser)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [input.AreaName, input.MapRows, input.MapCols, input.GapX, input.GapY, input.EmptyRowHeight, input.EmptyColWidth, input.OrderBy, input.Status, input.operator, input.operator]);
        const area = await this.findById(result.insertId);
        if (!area)
            throw new Error('Created area could not be loaded');
        return area;
    }
    async update(areaId, input) {
        // 区域改名时同步机台上的区域名
        const before = await this.findById(areaId);
        if (!before)
            return null;
        const [result] = await this.pool.execute(`UPDATE t_area SET AreaName = ?, MapRows = ?, MapCols = ?, GapX = ?, GapY = ?,
         EmptyRowHeight = ?, EmptyColWidth = ?, OrderBy = ?, Status = ?, UpdateUser = ?
       WHERE AreaID = ?`, [input.AreaName, input.MapRows, input.MapCols, input.GapX, input.GapY, input.EmptyRowHeight, input.EmptyColWidth, input.OrderBy, input.Status, input.operator, areaId]);
        if (result.affectedRows === 0)
            return null;
        if (before.AreaName !== input.AreaName) {
            await this.pool.execute('UPDATE t_machine SET Area = ?, UpdateUser = ? WHERE Area = ?', [input.AreaName, input.operator, before.AreaName]);
        }
        return this.findById(areaId);
    }
    async deactivate(areaId, operator) {
        const [result] = await this.pool.execute('UPDATE t_area SET Status = 0, UpdateUser = ? WHERE AreaID = ?', [operator, areaId]);
        return result.affectedRows > 0;
    }
}
//# sourceMappingURL=area-repository.js.map