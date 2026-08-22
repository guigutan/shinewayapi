const toMachineType = (row) => {
    const version = row.IconUpdatedAt ? encodeURIComponent(row.IconUpdatedAt) : null;
    return {
        ...row,
        IconUrl: version ? `/api/machine-types/${encodeURIComponent(row.Stype)}/icon?v=${version}` : null,
    };
};
export class MachineTypeRepository {
    pool;
    constructor(pool) {
        this.pool = pool;
    }
    async list(activeOnly = false) {
        const [rows] = await this.pool.execute(`SELECT mt.Stype, mt.DisplayName, mt.Status, mt.OrderBy, mt.IconMime,
              DATE_FORMAT(mt.IconUpdatedAt, '%Y-%m-%d %H:%i:%s.%f') AS IconUpdatedAt,
              mt.CreateTime, mt.UpdateTime, COUNT(m.MachineID) AS MachineCount
         FROM t_machine_type AS mt
         LEFT JOIN t_machine AS m ON m.Stype = mt.Stype
        ${activeOnly ? 'WHERE mt.Status = 1' : ''}
        GROUP BY mt.Stype, mt.DisplayName, mt.Status, mt.OrderBy, mt.IconMime,
                 mt.IconUpdatedAt, mt.CreateTime, mt.UpdateTime
        ORDER BY mt.OrderBy, mt.Stype`);
        return rows.map(toMachineType);
    }
    async find(stype) {
        const rows = await this.list();
        return rows.find((row) => row.Stype === stype) ?? null;
    }
    async create(input) {
        await this.pool.execute(`INSERT INTO t_machine_type (Stype, DisplayName, Status, OrderBy)
       VALUES (?, ?, ?, ?)`, [input.Stype, input.DisplayName, input.Status, input.OrderBy]);
        const result = await this.find(input.Stype);
        if (!result)
            throw new Error('Created machine type could not be loaded');
        return result;
    }
    async update(stype, input) {
        const [result] = await this.pool.execute(`UPDATE t_machine_type
          SET DisplayName = ?, Status = ?, OrderBy = ?
        WHERE Stype = ?`, [input.DisplayName, input.Status, input.OrderBy, stype]);
        if (result.affectedRows === 0)
            return null;
        return this.find(stype);
    }
    async deactivate(stype) {
        const [result] = await this.pool.execute('UPDATE t_machine_type SET Status = 0 WHERE Stype = ?', [stype]);
        return result.affectedRows > 0;
    }
    async updateIcon(stype, icon) {
        const [result] = await this.pool.execute(`UPDATE t_machine_type
          SET IconData = ?, IconMime = ?, IconUpdatedAt = CURRENT_TIMESTAMP(6)
        WHERE Stype = ?`, [icon.data, icon.mime, stype]);
        if (result.affectedRows === 0)
            return null;
        return this.find(stype);
    }
    async getIcon(stype) {
        const [rows] = await this.pool.execute(`SELECT IconData, IconMime,
              DATE_FORMAT(IconUpdatedAt, '%Y-%m-%d %H:%i:%s.%f') AS IconUpdatedAt
         FROM t_machine_type
        WHERE Stype = ? AND IconData IS NOT NULL
        LIMIT 1`, [stype]);
        const row = rows[0];
        return row ? { data: row.IconData, mime: row.IconMime, updatedAt: row.IconUpdatedAt } : null;
    }
}
//# sourceMappingURL=machine-type-repository.js.map