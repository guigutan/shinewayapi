import { z } from 'zod';
const filtersSchema = z.object({
    name: z.string().trim().max(100).default(''),
    workCode: z.string().trim().max(50).default(''),
    hrNumber: z.string().trim().max(50).default(''),
    startDate: z.iso.date(),
    endDate: z.iso.date(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(10).max(5000).default(20),
}).refine((value) => value.startDate <= value.endDate, { message: '开始日期不能晚于结束日期' });
export const attendanceRoutes = async (app, { corePool, attendancePool }) => {
    app.get('/unmatched-fingerprints', async () => {
        const [[rangeRows], [summaryRows], [userRows]] = await Promise.all([
            attendancePool.query(`
        SELECT DATE_FORMAT(DATE_SUB(NOW(), INTERVAL 1 MONTH), '%Y-%m-%d %H:%i:%s') AS startTime,
               DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s') AS endTime`),
            attendancePool.query(`
        SELECT TRIM(HrNumber) AS hrNumber, COUNT(*) AS punchCount,
               MIN(LogTime) AS firstPunchTime, MAX(LogTime) AS lastPunchTime
        FROM t_attendance
        WHERE LogTime >= DATE_SUB(NOW(), INTERVAL 1 MONTH)
          AND HrNumber IS NOT NULL AND TRIM(HrNumber) <> ''
        GROUP BY TRIM(HrNumber)
        ORDER BY lastPunchTime DESC`),
            corePool.query(`
        SELECT DISTINCT TRIM(HrNumber) AS hrNumber
        FROM t_user
        WHERE HrNumber IS NOT NULL AND TRIM(HrNumber) <> ''`),
        ]);
        const maintained = new Set(userRows.map(row => String(row['hrNumber'])));
        const data = summaryRows
            .filter(row => !maintained.has(String(row['hrNumber'])))
            .map(row => ({
            hrNumber: String(row['hrNumber']),
            punchCount: Number(row['punchCount']),
            firstPunchTime: String(row['firstPunchTime']),
            lastPunchTime: String(row['lastPunchTime']),
        }));
        return {
            data,
            meta: {
                startTime: String(rangeRows[0]?.['startTime'] ?? ''),
                endTime: String(rangeRows[0]?.['endTime'] ?? ''),
                total: data.length,
            },
        };
    });
    app.get('/', async (request) => {
        const filters = filtersSchema.parse(request.query);
        let allowedHrNumbers = filters.hrNumber ? [filters.hrNumber] : null;
        // User identity and attendance live in different databases. Resolve the
        // user's fingerprint number in the core database before querying punches.
        if (filters.name || filters.workCode) {
            const [users] = await corePool.execute(`
        SELECT HrNumber FROM t_user
        WHERE (? = '' OR UserName = ?)
          AND (? = '' OR UserNO = ?)
          AND HrNumber IS NOT NULL AND HrNumber <> ''`, [filters.name, filters.name, filters.workCode, filters.workCode]);
            const resolved = users.map((row) => String(row['HrNumber']));
            allowedHrNumbers = allowedHrNumbers
                ? allowedHrNumbers.filter((value) => resolved.includes(value))
                : resolved;
            if (!allowedHrNumbers.length)
                return {
                    data: [], meta: { page: filters.page, pageSize: filters.pageSize, total: 0, pageCount: 0 },
                };
        }
        const hrCondition = allowedHrNumbers
            ? ` AND HrNumber IN (${allowedHrNumbers.map(() => '?').join(',')})`
            : '';
        const whereSql = `
      WHERE LogTime >= CONCAT(?, ' 00:00:00')
        AND LogTime < DATE_ADD(?, INTERVAL 1 DAY)
        ${hrCondition}`;
        const queryParams = [filters.startDate, filters.endDate, ...(allowedHrNumbers ?? [])];
        const [countRows] = await attendancePool.execute(`
      SELECT COUNT(*) AS total FROM t_attendance ${whereSql}`, queryParams);
        const total = Number(countRows[0]?.['total'] ?? 0);
        const pageCount = Math.ceil(total / filters.pageSize);
        const page = pageCount ? Math.min(filters.page, pageCount) : 1;
        const [punches] = await attendancePool.execute(`
      SELECT HrNumber AS hrNumber, LogTime AS logTime
      FROM t_attendance
      ${whereSql}
      ORDER BY LogTime DESC, ID DESC
      LIMIT ? OFFSET ?`, [...queryParams, filters.pageSize, (page - 1) * filters.pageSize]);
        const punchHrNumbers = [...new Set(punches.map((row) => String(row['hrNumber'])))];
        const usersByHrNumber = new Map();
        if (punchHrNumbers.length) {
            const [users] = await corePool.query(`
        SELECT UserNO AS userNO, UserName AS userName, HrNumber AS hrNumber
        FROM t_user WHERE HrNumber IN (${punchHrNumbers.map(() => '?').join(',')})`, punchHrNumbers);
            for (const user of users)
                usersByHrNumber.set(String(user['hrNumber']), {
                    userNO: String(user['userNO']), userName: user['userName'] == null ? null : String(user['userName']),
                });
        }
        return { data: punches.map((row) => ({
                ...(usersByHrNumber.get(String(row['hrNumber'])) ?? { userNO: null, userName: null }),
                hrNumber: String(row['hrNumber']), logTime: row['logTime'],
            })), meta: { page, pageSize: filters.pageSize, total, pageCount } };
    });
};
//# sourceMappingURL=attendance.js.map