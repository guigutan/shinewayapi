import { z } from 'zod';
import { currentUser, requireAuth } from '../auth.js';
const nullableText = (max) => z.string().trim().max(max).nullable().optional().transform(v => v || null);
const productBody = z.object({ ProductCode: z.string().trim().min(1).max(80), ProductName: z.string().trim().min(1).max(160), ShortName: nullableText(80), CustomerPartNo: nullableText(80), Specification: nullableText(200), CycleSeconds: z.coerce.number().positive().max(86400), Cavities: z.coerce.number().int().positive().max(10000).default(1), Status: z.coerce.number().int().min(0).max(1).default(1) });
const scheduleBody = z.object({ MachineID: z.coerce.number().int().positive(), ProductID: z.coerce.number().int().positive().nullable(), StartTime: z.string().regex(/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/), Note: nullableText(255) });
const importedSchedule = z.object({ MachineNO: z.string().trim().min(1).max(50), ProductCode: nullableText(80), StartTime: z.string().regex(/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/), Note: nullableText(255) });
const id = z.object({ id: z.coerce.number().int().positive() });
const normalizeDateTime = (value) => { const normalized = value.replace('T', ' '); return normalized.length === 16 ? `${normalized}:00` : normalized; };
const businessKey = (value) => value.trim().toLocaleLowerCase('zh-CN');
const duplicateIndex = (values) => { const seen = new Set(); for (const [index, value] of values.entries()) {
    if (seen.has(value))
        return index;
    seen.add(value);
} return -1; };
const guard = (core, key, edit = false) => async (req, reply) => { await requireAuth(core)(req, reply); if (reply.sent)
    return; const [rows] = await core.execute('SELECT CanView,CanEdit FROM t_module_permission WHERE UserID=? AND ModuleKey=?', [currentUser(req).UserID, key]); const allowed = edit ? Boolean(rows[0]?.['CanEdit']) : Boolean(rows[0]?.['CanView']); if (!allowed)
    return reply.status(403).send({ error: '没有该模块权限' }); };
export const productionPlanningRoutes = async (app, { corePool, scadaPool }) => {
    app.get('/products', { preHandler: guard(corePool, 'products') }, async (req) => { const q = z.object({ includeInactive: z.coerce.boolean().default(true) }).parse(req.query); const [rows] = await scadaPool.execute('SELECT ProductID,ProductCode,ProductName,ShortName,CustomerPartNo,Specification,CycleSeconds,Cavities,Status,CreateTime,UpdateTime FROM t_product ' + (q.includeInactive ? '' : 'WHERE Status=1 ') + 'ORDER BY Status DESC,ProductCode'); return { data: rows }; });
    app.post('/products', { preHandler: guard(corePool, 'products', true) }, async (req, reply) => { const b = productBody.parse(req.body); const [r] = await scadaPool.execute('INSERT INTO t_product(ProductCode,ProductName,ShortName,CustomerPartNo,Specification,CycleSeconds,Cavities,Status) VALUES(?,?,?,?,?,?,?,?)', [b.ProductCode, b.ProductName, b.ShortName, b.CustomerPartNo, b.Specification, b.CycleSeconds, b.Cavities, b.Status]); return reply.status(201).send({ data: { ProductID: r.insertId, ...b } }); });
    app.post('/products/import', { preHandler: guard(corePool, 'products', true) }, async (req, reply) => {
        const body = z.object({ rows: z.array(productBody).min(1).max(5000) }).parse(req.body);
        const duplicate = duplicateIndex(body.rows.map(row => businessKey(row.ProductCode)));
        if (duplicate >= 0)
            return reply.status(400).send({ error: `产品编码在导入文件中重复：${body.rows[duplicate].ProductCode}` });
        const connection = await scadaPool.getConnection();
        let inserted = 0, updated = 0;
        try {
            await connection.beginTransaction();
            const [existingRows] = await connection.query('SELECT ProductID,ProductCode FROM t_product');
            const existing = new Map(existingRows.map(row => [businessKey(String(row['ProductCode'])), Number(row['ProductID'])]));
            for (const row of body.rows) {
                const key = businessKey(row.ProductCode), productId = existing.get(key);
                const values = [row.ProductName, row.ShortName, row.CustomerPartNo, row.Specification, row.CycleSeconds, row.Cavities, row.Status];
                if (productId) {
                    await connection.execute('UPDATE t_product SET ProductName=?,ShortName=?,CustomerPartNo=?,Specification=?,CycleSeconds=?,Cavities=?,Status=? WHERE ProductID=?', [...values, productId]);
                    updated++;
                }
                else {
                    const [result] = await connection.execute('INSERT INTO t_product(ProductCode,ProductName,ShortName,CustomerPartNo,Specification,CycleSeconds,Cavities,Status) VALUES(?,?,?,?,?,?,?,?)', [row.ProductCode, ...values]);
                    existing.set(key, result.insertId);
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
    app.put('/products/:id', { preHandler: guard(corePool, 'products', true) }, async (req) => { const p = id.parse(req.params), b = productBody.parse(req.body); await scadaPool.execute('UPDATE t_product SET ProductCode=?,ProductName=?,ShortName=?,CustomerPartNo=?,Specification=?,CycleSeconds=?,Cavities=?,Status=? WHERE ProductID=?', [b.ProductCode, b.ProductName, b.ShortName, b.CustomerPartNo, b.Specification, b.CycleSeconds, b.Cavities, b.Status, p.id]); return { data: { ProductID: p.id, ...b } }; });
    app.delete('/products/:id', { preHandler: guard(corePool, 'products', true) }, async (req, reply) => { const p = id.parse(req.params); await scadaPool.execute('UPDATE t_product SET Status=0 WHERE ProductID=?', [p.id]); return reply.status(204).send(); });
    app.get('/machines', { preHandler: guard(corePool, 'schedules') }, async () => { const [rows] = await scadaPool.query('SELECT MachineID,MachineNO,ShortName,Area,Status FROM t_machine WHERE Status=1 ORDER BY Area,COALESCE(OrderBy,0),MachineNO'); return { data: rows }; });
    app.get('/schedules', { preHandler: guard(corePool, 'schedules') }, async (req) => { const q = z.object({ start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), end: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), area: z.string().trim().max(30).optional(), machineId: z.coerce.number().int().positive().optional() }).parse(req.query); const start = `${q.start} 00:00:00`, params = [`${q.end} 23:59:59`, start, start]; let where = 's.StartTime<=? AND (s.StartTime>=? OR s.StartTime=(SELECT MAX(s0.StartTime) FROM t_machine_schedule s0 WHERE s0.MachineID=s.MachineID AND s0.StartTime<?))'; if (q.area) {
        where += ' AND m.Area=?';
        params.push(q.area);
    } if (q.machineId) {
        where += ' AND s.MachineID=?';
        params.push(q.machineId);
    } const [rows] = await scadaPool.execute(`SELECT s.ScheduleID,s.MachineID,m.MachineNO,m.Area,s.ProductID,p.ProductCode,p.ProductName,p.ShortName,p.CycleSeconds,p.Cavities,s.StartTime,s.Note,s.CreateUser,s.CreateTime FROM t_machine_schedule s JOIN t_machine m ON m.MachineID=s.MachineID LEFT JOIN t_product p ON p.ProductID=s.ProductID WHERE ${where} ORDER BY m.Area,COALESCE(m.OrderBy,0),m.MachineNO,s.StartTime`, params); return { data: rows }; });
    app.post('/schedules', { preHandler: guard(corePool, 'schedules', true) }, async (req, reply) => { const b = scheduleBody.parse(req.body), operator = currentUser(req).UserNO; const [r] = await scadaPool.execute('INSERT INTO t_machine_schedule(MachineID,ProductID,StartTime,Note,CreateUser) VALUES(?,?,?,?,?)', [b.MachineID, b.ProductID, normalizeDateTime(b.StartTime), b.Note, operator]); return reply.status(201).send({ data: { ScheduleID: r.insertId, ...b, CreateUser: operator } }); });
    app.post('/schedules/import', { preHandler: guard(corePool, 'schedules', true) }, async (req, reply) => {
        const body = z.object({ rows: z.array(importedSchedule).min(1).max(5000) }).parse(req.body), operator = currentUser(req).UserNO;
        const keys = body.rows.map(row => `${businessKey(row.MachineNO)}\u0000${normalizeDateTime(row.StartTime)}`);
        const repeatedAt = duplicateIndex(keys);
        if (repeatedAt >= 0)
            return reply.status(400).send({ error: `第 ${repeatedAt + 2} 行的机台和开始时间在导入文件中重复` });
        const connection = await scadaPool.getConnection();
        let inserted = 0, updated = 0, inTransaction = false;
        try {
            const [machineRows] = await connection.query('SELECT MachineID,MachineNO FROM t_machine');
            const machines = new Map(machineRows.map(row => [businessKey(String(row['MachineNO'])), Number(row['MachineID'])]));
            const [productRows] = await connection.query('SELECT ProductID,ProductCode FROM t_product');
            const products = new Map(productRows.map(row => [businessKey(String(row['ProductCode'])), Number(row['ProductID'])]));
            for (const [index, row] of body.rows.entries()) {
                if (!machines.has(businessKey(row.MachineNO)))
                    return reply.status(400).send({ error: `第 ${index + 2} 行机台编码不存在：${row.MachineNO}` });
                if (row.ProductCode && !products.has(businessKey(row.ProductCode)))
                    return reply.status(400).send({ error: `第 ${index + 2} 行产品编码不存在：${row.ProductCode}` });
            }
            await connection.beginTransaction();
            inTransaction = true;
            for (const row of body.rows) {
                const machineId = machines.get(businessKey(row.MachineNO)), productId = row.ProductCode ? products.get(businessKey(row.ProductCode)) : null, startTime = normalizeDateTime(row.StartTime);
                const [existing] = await connection.execute('SELECT ScheduleID FROM t_machine_schedule WHERE MachineID=? AND StartTime=? LIMIT 1', [machineId, startTime]);
                if (existing.length) {
                    await connection.execute('UPDATE t_machine_schedule SET ProductID=?,Note=? WHERE ScheduleID=?', [productId, row.Note, existing[0]['ScheduleID']]);
                    updated++;
                }
                else {
                    await connection.execute('INSERT INTO t_machine_schedule(MachineID,ProductID,StartTime,Note,CreateUser) VALUES(?,?,?,?,?)', [machineId, productId, startTime, row.Note, operator]);
                    inserted++;
                }
            }
            await connection.commit();
            inTransaction = false;
            return { data: { total: body.rows.length, inserted, updated } };
        }
        catch (error) {
            if (inTransaction)
                await connection.rollback();
            throw error;
        }
        finally {
            connection.release();
        }
    });
    app.put('/schedules/:id', { preHandler: guard(corePool, 'schedules', true) }, async (req) => { const p = id.parse(req.params), b = scheduleBody.parse(req.body); await scadaPool.execute('UPDATE t_machine_schedule SET MachineID=?,ProductID=?,StartTime=?,Note=? WHERE ScheduleID=?', [b.MachineID, b.ProductID, normalizeDateTime(b.StartTime), b.Note, p.id]); return { data: { ScheduleID: p.id, ...b } }; });
    app.delete('/schedules/:id', { preHandler: guard(corePool, 'schedules', true) }, async (req, reply) => { const p = id.parse(req.params); await scadaPool.execute('DELETE FROM t_machine_schedule WHERE ScheduleID=?', [p.id]); return reply.status(204).send(); });
};
//# sourceMappingURL=production-planning.js.map