const machineColumns = `MachineID, MachineNO, ShortName, FullName, Brand, Model,
  Detail, Area, Stype, OutDate, Status, MacAddr, IpAddr, PortNum, OrderBy,
  trCount, tdCount, colIndex, tempItem, tempOneToMany,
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
        const [result] = await this.pool.execute(`INSERT INTO t_machine (
         MachineNO, ShortName, FullName, Brand, Model, Detail, Area, Stype,
         OutDate, Status, MacAddr, IpAddr, PortNum, OrderBy, trCount, tdCount,
         colIndex, tempItem, tempOneToMany, CreateUser, UpdateUser
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [...mutationValues(input), input.operator, input.operator]);
        const machine = await this.findById(result.insertId);
        if (!machine)
            throw new Error('Created machine could not be loaded');
        return machine;
    }
    async update(machineId, input) {
        const [result] = await this.pool.execute(`UPDATE t_machine SET
         MachineNO = ?, ShortName = ?, FullName = ?, Brand = ?, Model = ?,
         Detail = ?, Area = ?, Stype = ?, OutDate = ?, Status = ?, MacAddr = ?,
         IpAddr = ?, PortNum = ?, OrderBy = ?, trCount = ?, tdCount = ?,
         colIndex = ?, tempItem = ?, tempOneToMany = ?, UpdateUser = ?
       WHERE MachineID = ?`, [...mutationValues(input), input.operator, machineId]);
        if (result.affectedRows === 0)
            return null;
        return this.findById(machineId);
    }
    async deactivate(machineId, operator) {
        const [result] = await this.pool.execute('UPDATE t_machine SET Status = 0, UpdateUser = ? WHERE MachineID = ?', [operator, machineId]);
        return result.affectedRows > 0;
    }
}
//# sourceMappingURL=machine-repository.js.map