import { z } from 'zod';
import { currentUser, hashPassword, requireAuth } from '../auth.js';
const modules = ['dashboard', 'machines', 'machine-types', 'products', 'schedules', 'qr-quality', 'collection', 'attendance', 'reports', 'users', 'departments', 'settings'];
const id = z.object({ id: z.coerce.number().int().positive() });
const permission = async (pool, userId, key, edit = false) => {
    const [r] = await pool.execute('SELECT CanView,CanEdit FROM t_module_permission WHERE UserID=? AND ModuleKey=?', [userId, key]);
    return edit ? Boolean(r[0]?.['CanEdit']) : Boolean(r[0]?.['CanView']);
};
const guard = (pool, key, edit = false) => async (req, reply) => { await requireAuth(pool)(req, reply); if (reply.sent)
    return; if (!await permission(pool, currentUser(req).UserID, key, edit))
    return reply.status(403).send({ error: '没有该模块权限' }); };
const guardUserSync = (pool) => async (req, reply) => { await requireAuth(pool)(req, reply); if (reply.sent)
    return; const userId = currentUser(req).UserID; if (!await permission(pool, userId, 'users', true) && !await permission(pool, userId, 'attendance', true))
    return reply.status(403).send({ error: '没有同步 OA 用户的权限' }); };
const userBody = z.object({ UserNO: z.string().trim().min(1).max(50), UserName: z.string().trim().min(1).max(100), DepartmentID: z.number().int().positive().nullable(), Sex: z.string().max(20).nullable().optional(), ProfessionalTitle: z.string().max(100).nullable().optional(), Position: z.string().max(100).nullable().optional(), WageGrade: z.string().max(50).nullable().optional(), Status: z.number().int().min(0).max(1), HireDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), HrNumber: z.string().max(50).nullable().optional() });
const importedUser = z.object({ UserNO: z.string().trim().min(1).max(50), UserName: z.string().trim().min(1).max(100), DepartmentName: z.string().trim().max(100).default(''), Sex: z.string().trim().max(20).default(''), ProfessionalTitle: z.string().trim().max(100).default(''), Position: z.string().trim().max(100).default(''), WageGrade: z.string().trim().max(50).default(''), Status: z.coerce.number().int().min(0).max(1).default(1), HireDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).default('1900-01-01'), HrNumber: z.string().trim().max(50).default('') });
const value = (input) => String(input ?? '').trim();
const dateValue = (primary, fallback) => { const candidate = value(primary) || value(fallback); return /^\d{4}-\d{2}-\d{2}$/.test(candidate) ? candidate : '1900-01-01'; };
export const adminUserRoutes = async (app, { pool, oaPool }) => {
    app.get('/departments', { preHandler: guard(pool, 'departments') }, async () => { const [rows] = await pool.query('SELECT d.ID,d.DepartmentName,COUNT(u.UserID) UserCount FROM t_department d LEFT JOIN t_user u ON u.DepartmentID=d.ID GROUP BY d.ID,d.DepartmentName ORDER BY d.ID'); return { data: rows }; });
    app.post('/departments', { preHandler: guard(pool, 'departments', true) }, async (req, reply) => { const b = z.object({ DepartmentName: z.string().trim().min(1).max(100) }).parse(req.body); const [r] = await pool.execute('INSERT INTO t_department(DepartmentName) VALUES(?)', [b.DepartmentName]); return reply.status(201).send({ data: { ID: r.insertId, ...b } }); });
    app.put('/departments/:id', { preHandler: guard(pool, 'departments', true) }, async (req) => { const p = id.parse(req.params), b = z.object({ DepartmentName: z.string().trim().min(1).max(100) }).parse(req.body); await pool.execute('UPDATE t_department SET DepartmentName=? WHERE ID=?', [b.DepartmentName, p.id]); return { data: { ID: p.id, ...b } }; });
    app.delete('/departments/:id', { preHandler: guard(pool, 'departments', true) }, async (req, reply) => { const p = id.parse(req.params); const [r] = await pool.execute('SELECT COUNT(*) total FROM t_user WHERE DepartmentID=?', [p.id]); if (Number(r[0]?.['total']))
        return reply.status(409).send({ error: '该部门仍有用户，不能删除' }); await pool.execute('DELETE FROM t_department WHERE ID=?', [p.id]); return reply.status(204).send(); });
    app.get('/users', { preHandler: guard(pool, 'users') }, async () => { const [rows] = await pool.query('SELECT u.UserID,u.UserNO,u.UserName,u.DepartmentID,d.DepartmentName,u.Sex,u.ProfessionalTitle,u.Position,u.WageGrade,u.Status,u.HireDate,u.HrNumber FROM t_user u LEFT JOIN t_department d ON d.ID=u.DepartmentID ORDER BY u.UserID'); return { data: rows }; });
    app.post('/users', { preHandler: guard(pool, 'users', true) }, async (req, reply) => { const b = userBody.extend({ Password: z.string().min(8).default('Aa123456') }).parse(req.body); const [r] = await pool.execute('INSERT INTO t_user(UserNO,UserName,Password,DepartmentID,Sex,ProfessionalTitle,Position,WageGrade,Status,HireDate,HrNumber) VALUES(?,?,?,?,?,?,?,?,?,?,?)', [b.UserNO, b.UserName, hashPassword(b.Password), b.DepartmentID, b.Sex ?? null, b.ProfessionalTitle ?? null, b.Position ?? null, b.WageGrade ?? null, b.Status, b.HireDate, b.HrNumber ?? null]); for (const key of ['attendance', 'reports'])
        await pool.execute('INSERT INTO t_module_permission(UserID,ModuleKey,CanView,CanEdit) VALUES(?,?,1,0)', [r.insertId, key]); return reply.status(201).send({ data: { UserID: r.insertId, ...b, Password: undefined } }); });
    app.post('/users/import-information', { preHandler: guard(pool, 'users', true) }, async (req) => {
        const body = z.object({ rows: z.array(importedUser).min(1).max(5000) }).parse(req.body);
        const connection = await pool.getConnection();
        let inserted = 0, updated = 0;
        try {
            await connection.beginTransaction();
            const departmentIds = new Map();
            const [existingDepartments] = await connection.query('SELECT ID,DepartmentName FROM t_department');
            for (const row of existingDepartments)
                departmentIds.set(String(row['DepartmentName']), Number(row['ID']));
            for (const row of body.rows) {
                let departmentId = null;
                if (row.DepartmentName) {
                    departmentId = departmentIds.get(row.DepartmentName) ?? null;
                    if (!departmentId) {
                        const [result] = await connection.execute('INSERT INTO t_department(DepartmentName) VALUES(?)', [row.DepartmentName]);
                        departmentId = result.insertId;
                        departmentIds.set(row.DepartmentName, departmentId);
                    }
                }
                const [existing] = await connection.execute('SELECT UserID FROM t_user WHERE UserNO=?', [row.UserNO]);
                if (existing.length) {
                    await connection.execute('UPDATE t_user SET UserName=?,DepartmentID=?,Sex=?,ProfessionalTitle=?,Position=?,WageGrade=?,Status=?,HireDate=?,HrNumber=COALESCE(NULLIF(?,\'\'),HrNumber) WHERE UserNO=?', [row.UserName, departmentId, row.Sex || null, row.ProfessionalTitle || null, row.Position || null, row.WageGrade || null, row.Status, row.HireDate, row.HrNumber, row.UserNO]);
                    updated++;
                }
                else {
                    const [result] = await connection.execute('INSERT INTO t_user(UserNO,UserName,Password,DepartmentID,Sex,ProfessionalTitle,Position,WageGrade,Status,HireDate,HrNumber) VALUES(?,?,?,?,?,?,?,?,?,?,?)', [row.UserNO, row.UserName, hashPassword('Aa123456'), departmentId, row.Sex || null, row.ProfessionalTitle || null, row.Position || null, row.WageGrade || null, row.Status, row.HireDate, row.HrNumber || null]);
                    for (const key of ['attendance', 'reports'])
                        await connection.execute('INSERT INTO t_module_permission(UserID,ModuleKey,CanView,CanEdit) VALUES(?,?,1,0)', [result.insertId, key]);
                    inserted++;
                }
            }
            await connection.commit();
            return { data: { total: body.rows.length, inserted, updated } };
        }
        catch (error) {
            await connection.rollback();
            throw error;
        }
        finally {
            connection.release();
        }
    });
    app.post('/users/sync-oa', { preHandler: guardUserSync(pool) }, async () => {
        if (!oaPool.connected)
            await oaPool.connect();
        const oaResult = await oaPool.request().query(`
      SELECT r.workcode AS UserNO,r.lastname AS UserName,d.departmentname AS DepartmentName,
        r.sex AS Sex,jc.name AS ProfessionalTitle,jt.jobtitlename AS Position,
        custom.field31 AS WageGrade,r.status AS OaStatus,r.companystartdate AS HireDate,
        r.startdate AS StartDate,custom.field22 AS HrNumber
      FROM HrmResource r
      LEFT JOIN HrmDepartment d ON d.id=r.departmentid
      LEFT JOIN HrmJobTitles jt ON jt.id=r.jobtitle
      LEFT JOIN HrmJobCall jc ON jc.id=r.jobcall
      OUTER APPLY (SELECT TOP 1 field22,field31 FROM cus_fielddata c WHERE c.id=r.id AND c.scope='HrmCustomFieldByInfoType' AND c.scopeid=-1) custom
      WHERE NULLIF(LTRIM(RTRIM(r.workcode)),'') IS NOT NULL
    `);
        const connection = await pool.getConnection();
        let inserted = 0, updated = 0, skippedInactive = 0, skippedInvalid = 0;
        try {
            await connection.beginTransaction();
            const [existingUsers] = await connection.query('SELECT UserID,UserNO FROM t_user');
            const userIds = new Map(existingUsers.map(row => [value(row['UserNO']), Number(row['UserID'])]));
            const [existingDepartments] = await connection.query('SELECT ID,DepartmentName FROM t_department');
            const departmentIds = new Map(existingDepartments.map(row => [value(row['DepartmentName']), Number(row['ID'])]));
            const seen = new Set();
            for (const row of oaResult.recordset) {
                const userNO = value(row.UserNO), userName = value(row.UserName);
                if (!userNO || !userName || seen.has(userNO)) {
                    skippedInvalid++;
                    continue;
                }
                seen.add(userNO);
                const oaStatus = Number(row.OaStatus), status = Number.isFinite(oaStatus) && oaStatus < 4 ? 1 : 0;
                const existingId = userIds.get(userNO);
                if (!existingId && !status) {
                    skippedInactive++;
                    continue;
                }
                const departmentName = value(row.DepartmentName);
                let departmentId = null;
                if (departmentName) {
                    departmentId = departmentIds.get(departmentName) ?? null;
                    if (!departmentId) {
                        const [result] = await connection.execute('INSERT INTO t_department(DepartmentName) VALUES(?)', [departmentName]);
                        departmentId = result.insertId;
                        departmentIds.set(departmentName, departmentId);
                    }
                }
                const sex = value(row.Sex) === '0' ? '男' : value(row.Sex) === '1' ? '女' : value(row.Sex);
                if (existingId) {
                    await connection.execute('UPDATE t_user SET UserName=?,DepartmentID=?,Sex=?,ProfessionalTitle=?,Position=?,WageGrade=?,Status=?,HireDate=?,HrNumber=COALESCE(NULLIF(?,\'\'),HrNumber) WHERE UserNO=?', [userName, departmentId, sex || null, value(row.ProfessionalTitle) || null, value(row.Position) || null, value(row.WageGrade) || null, status, dateValue(row.HireDate, row.StartDate), value(row.HrNumber), userNO]);
                    updated++;
                    continue;
                }
                const [result] = await connection.execute('INSERT INTO t_user(UserNO,UserName,Password,DepartmentID,Sex,ProfessionalTitle,Position,WageGrade,Status,HireDate,HrNumber) VALUES(?,?,?,?,?,?,?,?,?,?,?)', [userNO, userName, hashPassword('Aa123456'), departmentId, sex || null, value(row.ProfessionalTitle) || null, value(row.Position) || null, value(row.WageGrade) || null, status, dateValue(row.HireDate, row.StartDate), value(row.HrNumber) || null]);
                for (const key of ['attendance', 'reports'])
                    await connection.execute('INSERT INTO t_module_permission(UserID,ModuleKey,CanView,CanEdit) VALUES(?,?,1,0)', [result.insertId, key]);
                userIds.set(userNO, result.insertId);
                inserted++;
            }
            await connection.commit();
            return { data: { total: oaResult.recordset.length, inserted, updated, skippedInactive, skippedInvalid } };
        }
        catch (error) {
            await connection.rollback();
            throw error;
        }
        finally {
            connection.release();
        }
    });
    app.post('/users/import-fingerprints', { preHandler: guard(pool, 'users', true) }, async (req) => {
        const body = z.object({ rows: z.array(z.object({ UserNO: z.string().trim().min(1).max(50), HrNumber: z.string().trim().min(1).max(50) })).min(1).max(5000) }).parse(req.body);
        const connection = await pool.getConnection();
        let updated = 0;
        const errors = [];
        try {
            await connection.beginTransaction();
            for (const [index, row] of body.rows.entries()) {
                const [result] = await connection.execute('UPDATE t_user SET HrNumber=? WHERE UserNO=?', [row.HrNumber, row.UserNO]);
                if (result.affectedRows)
                    updated++;
                else
                    errors.push({ row: index + 2, UserNO: row.UserNO, message: '未找到该工号' });
            }
            await connection.commit();
            return { data: { total: body.rows.length, updated, errors } };
        }
        catch (error) {
            await connection.rollback();
            throw error;
        }
        finally {
            connection.release();
        }
    });
    app.put('/users/:id', { preHandler: guard(pool, 'users', true) }, async (req) => { const p = id.parse(req.params), b = userBody.parse(req.body); await pool.execute('UPDATE t_user SET UserNO=?,UserName=?,DepartmentID=?,Sex=?,ProfessionalTitle=?,Position=?,WageGrade=?,Status=?,HireDate=?,HrNumber=? WHERE UserID=?', [b.UserNO, b.UserName, b.DepartmentID, b.Sex ?? null, b.ProfessionalTitle ?? null, b.Position ?? null, b.WageGrade ?? null, b.Status, b.HireDate, b.HrNumber ?? null, p.id]); return { data: { UserID: p.id, ...b } }; });
    app.post('/users/:id/reset-password', { preHandler: guard(pool, 'users', true) }, async (req, reply) => { const p = id.parse(req.params); await pool.execute('UPDATE t_user SET Password=? WHERE UserID=?', [hashPassword('Aa123456'), p.id]); await pool.execute('DELETE FROM t_auth_session WHERE UserID=?', [p.id]); return reply.status(204).send(); });
    app.get('/users/:id/permissions', { preHandler: guard(pool, 'users') }, async (req) => { const p = id.parse(req.params); const [rows] = await pool.execute('SELECT ModuleKey,CanView,CanEdit FROM t_module_permission WHERE UserID=?', [p.id]); const map = new Map(rows.map(r => [r['ModuleKey'], r])); return { data: modules.map(ModuleKey => ({ ModuleKey, CanView: Boolean(map.get(ModuleKey)?.['CanView']), CanEdit: Boolean(map.get(ModuleKey)?.['CanEdit']) })) }; });
    app.put('/users/:id/permissions', { preHandler: guard(pool, 'users', true) }, async (req) => { const p = id.parse(req.params), body = z.object({ permissions: z.array(z.object({ ModuleKey: z.enum(modules), CanView: z.boolean(), CanEdit: z.boolean() })) }).parse(req.body); const c = await pool.getConnection(); try {
        await c.beginTransaction();
        for (const x of body.permissions)
            await c.execute('INSERT INTO t_module_permission(UserID,ModuleKey,CanView,CanEdit) VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE CanView=VALUES(CanView),CanEdit=VALUES(CanEdit)', [p.id, x.ModuleKey, x.CanView || x.CanEdit, x.CanEdit]);
        await c.commit();
    }
    catch (e) {
        await c.rollback();
        throw e;
    }
    finally {
        c.release();
    } return { data: body.permissions }; });
    app.get('/my-permissions', { preHandler: requireAuth(pool) }, async (req) => { const [rows] = await pool.execute('SELECT ModuleKey,CanView,CanEdit FROM t_module_permission WHERE UserID=?', [currentUser(req).UserID]); return { data: rows }; });
};
//# sourceMappingURL=admin-users.js.map