const machineColumns = `MachineID, MachineNO, ShortName, FullName, Brand, Model,
  Detail, Area, Stype, OutDate, Status, MacAddr, IpAddr, PortNum, OrderBy,
  trCount, tdCount, rowIndex, colIndex, tempItem, tempOneToMany,
  CreateUser, CreateTime, UpdateUser, UpdateTime`;
const mutationValues = (input) => [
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
];
export class MachineRepository {
    pool;
    constructor(pool) {
        this.pool = pool;
    }
    async list(query) {
        const conditions = ['1 = 1'];
        const params = [];
        if (query.search) {
            conditions.push('(MachineNO LIKE ? OR ShortName LIKE ? OR FullName LIKE ? OR IpAddr LIKE ?)');
            const value = `%${query.search}%`;
            params.push(value, value, value, value);
        }
        if (query.area) {
            conditions.push('Area = ?');
            params.push(query.area);
        }
        if (query.status !== undefined) {
            conditions.push('Status = ?');
            params.push(query.status);
        }
        const where = conditions.join(' AND ');
        const [countRows] = await this.pool.execute(`SELECT COUNT(*) AS total FROM t_machine WHERE ${where}`, params);
        const offset = (query.page - 1) * query.pageSize;
        const [items] = await this.pool.execute(`SELECT ${machineColumns}
         FROM t_machine
        WHERE ${where}
        ORDER BY COALESCE(OrderBy, 0), MachineID
        LIMIT ? OFFSET ?`, [...params, query.pageSize, offset]);
        return { items, total: countRows[0]?.total ?? 0 };
    }
    async findById(machineId) {
        const [rows] = await this.pool.execute(`SELECT ${machineColumns} FROM t_machine WHERE MachineID = ? LIMIT 1`, [machineId]);
        return rows[0] ?? null;
    }
    async create(input) {
        await this.assertLayoutPosition(input);
        const [result] = await this.pool.execute(`INSERT INTO t_machine (
         MachineNO, ShortName, FullName, Brand, Model, Detail, Area, Stype,
         OutDate, Status, MacAddr, IpAddr, PortNum, OrderBy, trCount, tdCount,
         rowIndex, colIndex, tempItem, tempOneToMany, CreateUser, UpdateUser
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [...mutationValues(input), input.operator, input.operator]);
        if (input.trCount > 0 && input.tdCount > 0) {
            await this.pool.execute('UPDATE t_machine SET trCount=?,tdCount=? WHERE Area=? AND Status=1 AND MachineID<>?', [input.trCount, input.tdCount, input.Area, result.insertId]);
        }
        const machine = await this.findById(result.insertId);
        if (!machine)
            throw new Error('Created machine could not be loaded');
        return machine;
    }
    async update(machineId, input) {
        await this.assertLayoutPosition(input, machineId);
        const [result] = await this.pool.execute(`UPDATE t_machine SET
         MachineNO = ?, ShortName = ?, FullName = ?, Brand = ?, Model = ?,
         Detail = ?, Area = ?, Stype = ?, OutDate = ?, Status = ?, MacAddr = ?,
         IpAddr = ?, PortNum = ?, OrderBy = ?, trCount = ?, tdCount = ?,
         rowIndex = ?, colIndex = ?, tempItem = ?, tempOneToMany = ?, UpdateUser = ?
       WHERE MachineID = ?`, [...mutationValues(input), input.operator, machineId]);
        if (result.affectedRows === 0)
            return null;
        if (input.trCount > 0 && input.tdCount > 0) {
            await this.pool.execute('UPDATE t_machine SET trCount=?,tdCount=? WHERE Area=? AND Status=1 AND MachineID<>?', [input.trCount, input.tdCount, input.Area, machineId]);
        }
        return this.findById(machineId);
    }
    async assertLayoutPosition(input, machineId = 0) {
        if (input.rowIndex > input.trCount || input.colIndex > input.tdCount) {
            const error = new Error('机台所在行或所在列超出分布图范围');
            error.code = 'LAYOUT_POSITION_INVALID';
            throw error;
        }
        if (input.rowIndex === 0 || input.colIndex === 0)
            return;
        const [rows] = await this.pool.execute('SELECT MachineNO FROM t_machine WHERE Area=? AND rowIndex=? AND colIndex=? AND Status=1 AND MachineID<>? LIMIT 1', [input.Area, input.rowIndex, input.colIndex, machineId]);
        if (rows[0]) {
            const error = new Error(`该位置已被机台 ${String(rows[0]['MachineNO'])} 使用`);
            error.code = 'LAYOUT_POSITION_DUPLICATE';
            throw error;
        }
    }
    async deactivate(machineId, operator) {
        const [result] = await this.pool.execute('UPDATE t_machine SET Status = 0, UpdateUser = ? WHERE MachineID = ?', [operator, machineId]);
        return result.affectedRows > 0;
    }
}
//# sourceMappingURL=machine-repository.js.map