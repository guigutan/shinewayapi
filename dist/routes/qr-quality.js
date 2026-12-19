import crypto from 'node:crypto';
import { z } from 'zod';
import { currentUser, requireAuth } from '../auth.js';
import { evaluateQrRule, parseRuleConfig, qrOperators } from '../qr-rules.js';
const id = z.object({ id: z.coerce.number().int().positive() });
const nullableText = (max) => z.string().trim().max(max).nullable().optional().transform(value => value || null);
const conditionSchema = z.object({
    id: z.string().trim().min(1).max(80), name: z.string().trim().min(1).max(120), operator: z.enum(qrOperators),
    start: z.coerce.number().int().positive().optional(), length: z.coerce.number().int().positive().max(4096).optional(),
    otherStart: z.coerce.number().int().positive().optional(), otherLength: z.coerce.number().int().positive().max(4096).optional(),
    value: z.string().max(4000).optional(), min: z.coerce.number().optional(), max: z.coerce.number().optional(),
    attributeName: z.string().max(100).optional(), ignoreCase: z.boolean().optional(), negate: z.boolean().optional(),
    errorMessage: z.string().trim().min(1).max(500),
});
const configSchema = z.object({ matchMode: z.enum(['ALL', 'ANY']).default('ALL'), trim: z.boolean().default(true), conditions: z.array(conditionSchema).min(1).max(100) });
const ruleBody = z.object({ RuleName: z.string().trim().min(1).max(160), Description: nullableText(500), Status: z.coerce.number().int().min(0).max(1).default(1) });
const stationBody = z.object({ StationCode: z.string().trim().min(1).max(50), StationName: z.string().trim().min(1).max(120), Location: nullableText(200), Status: z.coerce.number().int().min(0).max(1).default(1) });
const guard = (core, edit = false) => async (request, reply) => {
    await requireAuth(core)(request, reply);
    if (reply.sent)
        return;
    const [rows] = await core.execute('SELECT CanView,CanEdit FROM t_module_permission WHERE UserID=? AND ModuleKey=?', [currentUser(request).UserID, 'qr-quality']);
    const allowed = edit ? Boolean(rows[0]?.['CanEdit']) : Boolean(rows[0]?.['CanView']);
    if (!allowed)
        return reply.status(403).send({ error: '没有包装扫码检验模块权限' });
};
const databaseCode = (error) => typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : undefined;
const nowText = () => new Date().toISOString().slice(0, 19).replace('T', ' ');
const loadBootstrap = async (pool, stationCode, productCode) => {
    const [rows] = await pool.execute(`SELECT p.ProductID,p.ProductCode,p.ProductName,p.ShortName,p.CustomerPartNo,p.Specification,
            r.RuleID,r.RuleName,v.VersionID,v.VersionNo,v.RuleConfig,
            s.StationID,s.StationCode,s.StationName,s.Location
       FROM t_product p
       JOIN t_product_qr_rule pr ON pr.ProductID=p.ProductID
       JOIN t_qr_rule r ON r.RuleID=pr.RuleID AND r.Status=1
       JOIN t_qr_rule_version v ON v.RuleID=r.RuleID AND v.VersionStatus=1
       JOIN t_scan_station s ON s.StationCode=? AND s.Status=1
      WHERE p.ProductCode=? AND p.Status=1
      ORDER BY v.VersionNo DESC LIMIT 1`, [stationCode, productCode]);
    return rows[0] ?? null;
};
const duplicateKey = (scope, row, hash) => {
    if (scope === 'GLOBAL')
        return `global:${hash}`;
    if (scope === 'PRODUCT')
        return `product:${row.ProductID}:${hash}`;
    if (scope === 'STATION')
        return `station:${row.StationID}:${hash}`;
    return null;
};
export const qrQualityRoutes = async (app, { corePool, scadaPool }) => {
    app.get('/admin/qr/summary', { preHandler: guard(corePool) }, async () => {
        const [[ruleRows], [stationRows], [scanRows]] = await Promise.all([
            scadaPool.query('SELECT COUNT(*) total,SUM(Status=1) active FROM t_qr_rule'),
            scadaPool.query('SELECT COUNT(*) total,SUM(Status=1) active FROM t_scan_station'),
            scadaPool.query('SELECT COUNT(*) total,SUM(IsPassed=1) passed,SUM(IsPassed=0) failed,SUM(IsDuplicate=1) duplicates FROM t_qr_scan_record WHERE ScanTime>=CURDATE()'),
        ]);
        return { data: { rules: ruleRows[0] ?? {}, stations: stationRows[0] ?? {}, today: scanRows[0] ?? {} } };
    });
    app.get('/admin/qr/rules', { preHandler: guard(corePool) }, async () => {
        const [rows] = await scadaPool.query(`SELECT r.RuleID,r.RuleName,r.Description,r.Status,r.CreateTime,r.UpdateTime,
      (SELECT MAX(VersionNo) FROM t_qr_rule_version v WHERE v.RuleID=r.RuleID AND v.VersionStatus=1) PublishedVersion,
      (SELECT VersionID FROM t_qr_rule_version v WHERE v.RuleID=r.RuleID AND v.VersionStatus=0 ORDER BY VersionNo DESC LIMIT 1) DraftVersionID,
      (SELECT VersionNo FROM t_qr_rule_version v WHERE v.RuleID=r.RuleID AND v.VersionStatus=0 ORDER BY VersionNo DESC LIMIT 1) DraftVersion,
      (SELECT COUNT(*) FROM t_product_qr_rule pr WHERE pr.RuleID=r.RuleID) ProductCount
      FROM t_qr_rule r ORDER BY r.Status DESC,r.RuleName`);
        return { data: rows };
    });
    app.get('/admin/qr/rules/:id', { preHandler: guard(corePool) }, async (request, reply) => {
        const params = id.parse(request.params);
        const [[rules], [versions], [products]] = await Promise.all([
            scadaPool.execute('SELECT RuleID,RuleName,Description,Status,CreateTime,UpdateTime FROM t_qr_rule WHERE RuleID=?', [params.id]),
            scadaPool.execute('SELECT VersionID,RuleID,VersionNo,VersionNote,RuleConfig,VersionStatus,CreateUser,CreateTime,PublishedUser,PublishedTime FROM t_qr_rule_version WHERE RuleID=? ORDER BY VersionNo DESC', [params.id]),
            scadaPool.execute('SELECT p.ProductID,p.ProductCode,p.ProductName FROM t_product_qr_rule pr JOIN t_product p ON p.ProductID=pr.ProductID WHERE pr.RuleID=? ORDER BY p.ProductCode', [params.id]),
        ]);
        if (!rules[0])
            return reply.status(404).send({ error: '规则不存在' });
        return { data: { ...rules[0], versions: versions.map(row => ({ ...row, RuleConfig: parseRuleConfig(row['RuleConfig']) })), products } };
    });
    app.post('/admin/qr/rules', { preHandler: guard(corePool, true) }, async (request, reply) => {
        const body = ruleBody.extend({ RuleConfig: configSchema.optional() }).parse(request.body);
        const user = currentUser(request).UserNO;
        const config = body.RuleConfig ?? { matchMode: 'ALL', trim: true, conditions: [{ id: crypto.randomUUID(), name: '二维码总长度', operator: 'LENGTH_EQUALS', length: 20, errorMessage: '二维码长度不正确' }] };
        const connection = await scadaPool.getConnection();
        try {
            await connection.beginTransaction();
            const [result] = await connection.execute('INSERT INTO t_qr_rule(RuleName,Description,Status,CreateUser,UpdateUser) VALUES(?,?,?,?,?)', [body.RuleName, body.Description, body.Status, user, user]);
            const [version] = await connection.execute('INSERT INTO t_qr_rule_version(RuleID,VersionNo,VersionNote,RuleConfig,VersionStatus,CreateUser) VALUES(?,1,?,?,0,?)', [result.insertId, '初始草稿', JSON.stringify(config), user]);
            await connection.commit();
            return reply.status(201).send({ data: { RuleID: result.insertId, VersionID: version.insertId } });
        }
        catch (error) {
            await connection.rollback();
            throw error;
        }
        finally {
            connection.release();
        }
    });
    app.put('/admin/qr/rules/:id', { preHandler: guard(corePool, true) }, async (request) => {
        const params = id.parse(request.params);
        const body = ruleBody.parse(request.body);
        const user = currentUser(request).UserNO;
        await scadaPool.execute('UPDATE t_qr_rule SET RuleName=?,Description=?,Status=?,UpdateUser=? WHERE RuleID=?', [body.RuleName, body.Description, body.Status, user, params.id]);
        return { data: { RuleID: params.id, ...body } };
    });
    app.put('/admin/qr/rules/:id/draft', { preHandler: guard(corePool, true) }, async (request, reply) => {
        const params = id.parse(request.params);
        const body = z.object({ VersionID: z.coerce.number().int().positive(), VersionNote: nullableText(300), RuleConfig: configSchema }).parse(request.body);
        const [result] = await scadaPool.execute('UPDATE t_qr_rule_version SET VersionNote=?,RuleConfig=? WHERE VersionID=? AND RuleID=? AND VersionStatus=0', [body.VersionNote, JSON.stringify(body.RuleConfig), body.VersionID, params.id]);
        if (!result.affectedRows)
            return reply.status(409).send({ error: '只能修改当前草稿版本' });
        return { data: { VersionID: body.VersionID } };
    });
    app.post('/admin/qr/rules/:id/new-version', { preHandler: guard(corePool, true) }, async (request, reply) => {
        const params = id.parse(request.params);
        const user = currentUser(request).UserNO;
        const [draft] = await scadaPool.execute('SELECT VersionID FROM t_qr_rule_version WHERE RuleID=? AND VersionStatus=0 LIMIT 1', [params.id]);
        if (draft.length)
            return reply.status(409).send({ error: '该规则已有未发布草稿' });
        const [published] = await scadaPool.execute('SELECT VersionNo,RuleConfig FROM t_qr_rule_version WHERE RuleID=? AND VersionStatus=1 ORDER BY VersionNo DESC LIMIT 1', [params.id]);
        if (!published[0])
            return reply.status(409).send({ error: '没有可复制的已发布版本' });
        const versionNo = Number(published[0]['VersionNo']) + 1;
        const [result] = await scadaPool.execute('INSERT INTO t_qr_rule_version(RuleID,VersionNo,VersionNote,RuleConfig,VersionStatus,CreateUser) VALUES(?,?,?,?,0,?)', [params.id, versionNo, `版本 ${versionNo} 草稿`, published[0]['RuleConfig'], user]);
        return reply.status(201).send({ data: { VersionID: result.insertId, VersionNo: versionNo } });
    });
    app.post('/admin/qr/rules/:id/publish', { preHandler: guard(corePool, true) }, async (request, reply) => {
        const params = id.parse(request.params);
        const body = z.object({ VersionID: z.coerce.number().int().positive() }).parse(request.body);
        const user = currentUser(request).UserNO;
        const connection = await scadaPool.getConnection();
        try {
            await connection.beginTransaction();
            const [draft] = await connection.execute('SELECT VersionID FROM t_qr_rule_version WHERE VersionID=? AND RuleID=? AND VersionStatus=0 FOR UPDATE', [body.VersionID, params.id]);
            if (!draft.length) {
                await connection.rollback();
                return reply.status(409).send({ error: '草稿不存在或已经发布' });
            }
            await connection.execute('UPDATE t_qr_rule_version SET VersionStatus=2 WHERE RuleID=? AND VersionStatus=1', [params.id]);
            await connection.execute('UPDATE t_qr_rule_version SET VersionStatus=1,PublishedUser=?,PublishedTime=NOW() WHERE VersionID=?', [user, body.VersionID]);
            await connection.commit();
            return { data: { VersionID: body.VersionID, PublishedTime: nowText() } };
        }
        catch (error) {
            await connection.rollback();
            throw error;
        }
        finally {
            connection.release();
        }
    });
    app.get('/admin/qr/product-links', { preHandler: guard(corePool) }, async () => {
        const [rows] = await scadaPool.query(`SELECT p.ProductID,p.ProductCode,p.ProductName,p.ShortName,p.Status,pr.RuleID,r.RuleName,
      (SELECT MAX(VersionNo) FROM t_qr_rule_version v WHERE v.RuleID=pr.RuleID AND v.VersionStatus=1) PublishedVersion
      FROM t_product p LEFT JOIN t_product_qr_rule pr ON pr.ProductID=p.ProductID LEFT JOIN t_qr_rule r ON r.RuleID=pr.RuleID
      ORDER BY p.Status DESC,p.ProductCode`);
        return { data: rows };
    });
    app.put('/admin/qr/products/:id/rule', { preHandler: guard(corePool, true) }, async (request) => {
        const params = id.parse(request.params);
        const body = z.object({ RuleID: z.coerce.number().int().positive().nullable() }).parse(request.body);
        const user = currentUser(request).UserNO;
        if (body.RuleID == null)
            await scadaPool.execute('DELETE FROM t_product_qr_rule WHERE ProductID=?', [params.id]);
        else
            await scadaPool.execute('INSERT INTO t_product_qr_rule(ProductID,RuleID,UpdateUser) VALUES(?,?,?) ON DUPLICATE KEY UPDATE RuleID=VALUES(RuleID),UpdateUser=VALUES(UpdateUser)', [params.id, body.RuleID, user]);
        return { data: { ProductID: params.id, RuleID: body.RuleID } };
    });
    app.get('/admin/qr/stations', { preHandler: guard(corePool) }, async () => { const [rows] = await scadaPool.query('SELECT StationID,StationCode,StationName,Location,Status,LastSeenTime,CreateTime,UpdateTime FROM t_scan_station ORDER BY Status DESC,StationCode'); return { data: rows }; });
    app.post('/admin/qr/stations', { preHandler: guard(corePool, true) }, async (request, reply) => { const body = stationBody.parse(request.body); const user = currentUser(request).UserNO; const [result] = await scadaPool.execute('INSERT INTO t_scan_station(StationCode,StationName,Location,Status,CreateUser,UpdateUser) VALUES(?,?,?,?,?,?)', [body.StationCode, body.StationName, body.Location, body.Status, user, user]); return reply.status(201).send({ data: { StationID: result.insertId, ...body } }); });
    app.put('/admin/qr/stations/:id', { preHandler: guard(corePool, true) }, async (request) => { const params = id.parse(request.params); const body = stationBody.parse(request.body); const user = currentUser(request).UserNO; await scadaPool.execute('UPDATE t_scan_station SET StationCode=?,StationName=?,Location=?,Status=?,UpdateUser=? WHERE StationID=?', [body.StationCode, body.StationName, body.Location, body.Status, user, params.id]); return { data: { StationID: params.id, ...body } }; });
    app.get('/admin/qr/scans', { preHandler: guard(corePool) }, async (request) => {
        const query = z.object({ start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), end: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), result: z.enum(['all', 'passed', 'failed', 'duplicate']).default('all'), keyword: z.string().trim().max(100).optional(), page: z.coerce.number().int().positive().default(1), pageSize: z.coerce.number().int().min(10).max(200).default(50) }).parse(request.query);
        const where = ['sr.ScanTime>=?', 'sr.ScanTime<DATE_ADD(?,INTERVAL 1 DAY)'];
        const values = [query.start, query.end];
        if (query.result === 'passed')
            where.push('sr.IsPassed=1');
        if (query.result === 'failed')
            where.push('sr.IsPassed=0');
        if (query.result === 'duplicate')
            where.push('sr.IsDuplicate=1');
        if (query.keyword) {
            where.push('(sr.QrCode LIKE ? OR p.ProductCode LIKE ? OR p.ProductName LIKE ? OR s.StationCode LIKE ? OR sr.UserNO LIKE ?)');
            const keyword = `%${query.keyword}%`;
            values.push(keyword, keyword, keyword, keyword, keyword);
        }
        const sqlWhere = where.join(' AND ');
        const offset = (query.page - 1) * query.pageSize;
        const [[countRows], [rows]] = await Promise.all([
            scadaPool.execute(`SELECT COUNT(*) total FROM t_qr_scan_record sr JOIN t_product p ON p.ProductID=sr.ProductID JOIN t_scan_station s ON s.StationID=sr.StationID WHERE ${sqlWhere}`, values),
            scadaPool.execute(`SELECT sr.ScanID,sr.RequestID,sr.QrCode,sr.IsPassed,sr.IsDuplicate,sr.FailureMessage,sr.ValidationJson,sr.ClientTime,sr.ScanTime,sr.UserNO,p.ProductCode,p.ProductName,p.CustomerPartNo,r.RuleName,v.VersionNo,s.StationCode,s.StationName FROM t_qr_scan_record sr JOIN t_product p ON p.ProductID=sr.ProductID JOIN t_qr_rule r ON r.RuleID=sr.RuleID JOIN t_qr_rule_version v ON v.VersionID=sr.VersionID JOIN t_scan_station s ON s.StationID=sr.StationID WHERE ${sqlWhere} ORDER BY sr.ScanID DESC LIMIT ? OFFSET ?`, [...values, query.pageSize, offset]),
        ]);
        return { data: rows.map(row => ({ ...row, ValidationJson: parseRuleConfig(row['ValidationJson']) })), meta: { page: query.page, pageSize: query.pageSize, total: Number(countRows[0]?.['total'] ?? 0) } };
    });
    app.get('/scan/bootstrap', { preHandler: requireAuth(corePool) }, async (request, reply) => {
        const query = z.object({ stationCode: z.string().trim().min(1).max(50), productCode: z.string().trim().min(1).max(80) }).parse(request.query);
        const row = await loadBootstrap(scadaPool, query.stationCode, query.productCode);
        if (!row)
            return reply.status(404).send({ error: '产品、已发布规则或有效工位不存在' });
        await scadaPool.execute('UPDATE t_scan_station SET LastSeenTime=NOW() WHERE StationID=?', [row.StationID]);
        return { data: { serverTime: nowText(), station: { StationID: row.StationID, StationCode: row.StationCode, StationName: row.StationName, Location: row.Location }, product: { ProductID: row.ProductID, ProductCode: row.ProductCode, ProductName: row.ProductName, ShortName: row.ShortName, CustomerPartNo: row.CustomerPartNo, Specification: row.Specification }, rule: { RuleID: row.RuleID, RuleName: row.RuleName, VersionID: row.VersionID, VersionNo: row.VersionNo, RuleConfig: parseRuleConfig(row.RuleConfig) } } };
    });
    app.get('/scan/session', { preHandler: requireAuth(corePool) }, async (request, reply) => {
        const query = z.object({ stationCode: z.string().trim().min(1).max(50) }).parse(request.query);
        const [rows] = await scadaPool.execute('SELECT StationID,StationCode,StationName,Location FROM t_scan_station WHERE StationCode=? AND Status=1 LIMIT 1', [query.stationCode]);
        const station = rows[0];
        if (!station)
            return reply.status(404).send({ error: '扫码工位不存在或已停用' });
        await scadaPool.execute('UPDATE t_scan_station SET LastSeenTime=NOW() WHERE StationID=?', [station['StationID']]);
        return { data: { station, user: currentUser(request), serverTime: nowText() } };
    });
    app.get('/scan/stations', { preHandler: requireAuth(corePool) }, async () => {
        const [rows] = await scadaPool.query('SELECT StationID,StationCode,StationName,Location FROM t_scan_station WHERE Status=1 ORDER BY StationCode');
        return { data: rows };
    });
    app.get('/scan/client-version', { preHandler: requireAuth(corePool) }, async () => ({
        data: {
            version: '1.1.3',
            downloadUrl: '/downloads/ShinewayScan-win-x64-v1.1.3.zip',
            releaseNotes: ['新增程序图标，标题栏颜色与界面统一', '防止重复运行：重复启动会提示查看右下角托盘', '关闭窗口自动最小化到托盘，从托盘图标右键菜单退出'],
            publishedAt: '2026-08-25T15:40:00+08:00',
            mandatory: false,
        },
    }));
    app.post('/scan/validate', { preHandler: requireAuth(corePool) }, async (request, reply) => {
        const body = z.object({ requestId: z.string().uuid(), stationCode: z.string().trim().min(1).max(50), productCode: z.string().trim().min(1).max(80), qrCode: z.string().min(1).max(1024), clientTime: z.string().datetime({ offset: true }).optional() }).parse(request.body);
        const [existing] = await scadaPool.execute('SELECT ScanID,IsPassed,IsDuplicate,FailureMessage,ValidationJson,ScanTime FROM t_qr_scan_record WHERE RequestID=?', [body.requestId]);
        if (existing[0])
            return { data: { ScanID: existing[0]['ScanID'], passed: Boolean(existing[0]['IsPassed']), duplicate: Boolean(existing[0]['IsDuplicate']), summary: existing[0]['FailureMessage'] || '检验合格', conditions: parseRuleConfig(existing[0]['ValidationJson']), scanTime: existing[0]['ScanTime'], replayed: true } };
        const row = await loadBootstrap(scadaPool, body.stationCode, body.productCode);
        if (!row)
            return reply.status(404).send({ error: '产品、已发布规则或有效工位不存在' });
        const validation = evaluateQrRule(body.qrCode, row, parseRuleConfig(row.RuleConfig));
        const hash = crypto.createHash('sha256').update(validation.normalizedCode).digest('hex');
        const key = validation.passed ? duplicateKey(validation.uniqueScope, row, hash) : null;
        const user = currentUser(request);
        const save = async (passed, duplicate, failure, conditions, acceptedKey) => {
            const [result] = await scadaPool.execute('INSERT INTO t_qr_scan_record(RequestID,ProductID,RuleID,VersionID,StationID,UserID,UserNO,QrCode,CodeHash,AcceptedDuplicateKey,IsPassed,IsDuplicate,FailureMessage,ValidationJson,ClientTime) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', [body.requestId, row.ProductID, row.RuleID, row.VersionID, row.StationID, user.UserID, user.UserNO, validation.normalizedCode, hash, acceptedKey, passed ? 1 : 0, duplicate ? 1 : 0, failure, JSON.stringify(conditions), body.clientTime?.slice(0, 19).replace('T', ' ') ?? null]);
            return result.insertId;
        };
        let scanId;
        let duplicate = false;
        if (!validation.passed)
            scanId = await save(false, false, validation.summary, validation.conditions, null);
        else {
            try {
                scanId = await save(true, false, null, validation.conditions, key);
            }
            catch (error) {
                if (databaseCode(error) !== 'ER_DUP_ENTRY' || !key)
                    throw error;
                duplicate = true;
                const [prior] = await scadaPool.execute('SELECT sr.ScanID,sr.ScanTime,s.StationCode,s.StationName,sr.UserNO FROM t_qr_scan_record sr JOIN t_scan_station s ON s.StationID=sr.StationID WHERE sr.AcceptedDuplicateKey=? LIMIT 1', [key]);
                const source = prior[0];
                const message = source ? `二维码已于 ${source['ScanTime']} 在 ${source['StationCode']} ${source['StationName']} 检验合格` : '二维码已经检验合格，请勿重复包装';
                const conditions = validation.conditions.map(item => item.operator === 'UNIQUE' ? { ...item, passed: false, actual: message, message } : item);
                scanId = await save(false, true, message, conditions, null);
                validation.passed = false;
                validation.summary = message;
                validation.conditions = conditions;
            }
        }
        await scadaPool.execute('UPDATE t_scan_station SET LastSeenTime=NOW() WHERE StationID=?', [row.StationID]);
        return { data: { ScanID: scanId, requestId: body.requestId, passed: validation.passed, duplicate, summary: validation.summary, conditions: validation.conditions, scanTime: nowText(), product: { ProductID: row.ProductID, ProductCode: row.ProductCode, ProductName: row.ProductName, CustomerPartNo: row.CustomerPartNo }, rule: { RuleID: row.RuleID, RuleName: row.RuleName, VersionID: row.VersionID, VersionNo: row.VersionNo }, station: { StationID: row.StationID, StationCode: row.StationCode, StationName: row.StationName } } };
    });
};
//# sourceMappingURL=qr-quality.js.map