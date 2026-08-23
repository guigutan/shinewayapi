const round = (value) => Math.round(value * 100) / 100;
const metric = (standard = 0, actual = 0) => ({
    standard: round(standard), actual: round(actual), rate: standard > 0 ? round(actual / standard * 100) : null,
});
const parseScadaNo = (value) => {
    const text = String(Math.trunc(value)).padStart(12, '0');
    return Date.UTC(Number(text.slice(0, 4)), Number(text.slice(4, 6)) - 1, Number(text.slice(6, 8)), Number(text.slice(8, 10)), Number(text.slice(10, 12)));
};
const parseSqlDate = (value) => {
    const text = value.replace('T', ' ');
    return Date.UTC(Number(text.slice(0, 4)), Number(text.slice(5, 7)) - 1, Number(text.slice(8, 10)), Number(text.slice(11, 13)), Number(text.slice(14, 16)), Number(text.slice(17, 19) || 0));
};
const formatSqlDate = (timestamp) => {
    const date = new Date(timestamp);
    const pad = (value) => String(value).padStart(2, '0');
    return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())}`;
};
const toScadaNo = (timestamp) => Number(formatSqlDate(timestamp).replace(/[-: ]/g, '').slice(0, 12));
const formatHour = (timestamp) => formatSqlDate(timestamp).slice(0, 13) + ':00';
const scheduleAt = (rows, timestamp) => {
    let low = 0;
    let high = rows.length - 1;
    let result;
    while (low <= high) {
        const middle = Math.floor((low + high) / 2);
        const candidate = rows[middle];
        if (!candidate)
            break;
        if (parseSqlDate(candidate.StartTime) <= timestamp) {
            result = candidate;
            low = middle + 1;
        }
        else
            high = middle - 1;
    }
    return result;
};
const overlapSeconds = (a1, a2, b1, b2) => Math.max(0, Math.min(a2, b2) - Math.max(a1, b1)) / 1000;
const standardFor = (schedules, products, range, productId) => {
    const start = parseScadaNo(range.start);
    const end = parseScadaNo(range.end);
    let total = 0;
    for (let index = 0; index < schedules.length; index += 1) {
        const item = schedules[index];
        if (!item)
            continue;
        const point = parseSqlDate(item.StartTime);
        if (point >= end || item.ProductID === null || (productId !== undefined && item.ProductID !== productId))
            continue;
        const product = products.get(item.ProductID);
        if (!product || product.CycleSeconds <= 0)
            continue;
        const nextItem = schedules[index + 1];
        const next = nextItem ? parseSqlDate(nextItem.StartTime) : end;
        total += overlapSeconds(point, next, start, end) / product.CycleSeconds * product.Cavities;
    }
    return total;
};
const hourlyRanges = (range) => {
    const result = [];
    const end = parseScadaNo(range.end);
    for (let cursor = parseScadaNo(range.start); cursor < end; cursor += 3_600_000)
        result.push({ start: toScadaNo(cursor), end: toScadaNo(Math.min(cursor + 3_600_000, end)) });
    return result;
};
export class ProductionAnalyticsRepository {
    pool;
    constructor(pool) { this.pool = pool; }
    async load(area, range, machineId) {
        const machineParams = [area];
        let machineWhere = 'Area=? AND Status=1';
        if (machineId) {
            machineWhere += ' AND MachineID=?';
            machineParams.push(machineId);
        }
        const [machines] = await this.pool.execute(`SELECT MachineID,MachineNO,ShortName FROM t_machine WHERE ${machineWhere} ORDER BY COALESCE(OrderBy,0),MachineNO`, machineParams);
        if (!machines.length)
            return { machines, products: [], schedules: new Map(), actual: [] };
        const machineIds = machines.map(item => item.MachineID);
        const placeholders = machineIds.map(() => '?').join(',');
        const [products] = await this.pool.query('SELECT ProductID,ProductCode,ProductName,ShortName,Specification,CycleSeconds,Cavities,Status FROM t_product ORDER BY ProductCode');
        const [scheduleRows] = await this.pool.execute(`SELECT ScheduleID,MachineID,ProductID,StartTime,Note FROM t_machine_schedule WHERE MachineID IN (${placeholders}) AND StartTime < ? ORDER BY MachineID,StartTime,ScheduleID`, [...machineIds, formatSqlDate(parseScadaNo(range.end))]);
        const [actual] = await this.pool.execute(`SELECT s.MachineID,s.ScadaNO,SUM(s.WkcntrSum) AS Actual FROM t_scadadata s FORCE INDEX (idx_scadano_area_hour)
       WHERE s.MachineID IN (${placeholders}) AND s.ScadaNO>=? AND s.ScadaNO<? AND s.WkcntrSum>0 GROUP BY s.MachineID,s.ScadaNO ORDER BY s.MachineID,s.ScadaNO`, [...machineIds, range.start, range.end]);
        const schedules = new Map();
        for (const row of scheduleRows) {
            const list = schedules.get(row.MachineID) ?? [];
            list.push(row);
            schedules.set(row.MachineID, list);
        }
        return { machines, products, schedules, actual };
    }
    async getReport(query) {
        const ranges = [query.today, query.last, query.current, query.hourly];
        const data = await this.load(query.area, { start: Math.min(...ranges.map(item => item.start)), end: Math.max(...ranges.map(item => item.end)) });
        return this.buildReport(query, data);
    }
    async getUnplannedMachinesLastHour(area, at) {
        const endTimestamp = parseScadaNo(at) + 60_000;
        const range = { start: toScadaNo(endTimestamp - 3_600_000), end: toScadaNo(endTimestamp) };
        const data = await this.load(area, range);
        const machineNames = new Map(data.machines.map(item => [item.MachineID, item.MachineNO]));
        const unplanned = new Set();
        for (const actual of data.actual) {
            const activeSchedule = scheduleAt(data.schedules.get(actual.MachineID) ?? [], parseScadaNo(actual.ScadaNO));
            if (activeSchedule?.ProductID)
                continue;
            const machineName = machineNames.get(actual.MachineID);
            if (machineName)
                unplanned.add(machineName);
        }
        return [...unplanned];
    }
    buildReport(query, data) {
        const productMap = new Map(data.products.map(item => [item.ProductID, item]));
        const hours = hourlyRanges(query.hourly);
        // Keep inactive products visible in historical reports because old schedules still belong to them.
        const reportProducts = data.products;
        const entities = query.dimension === 'machine'
            ? data.machines.map(item => ({ id: String(item.MachineID), code: item.MachineNO, name: item.ShortName || item.MachineNO }))
            : [...reportProducts.map(item => ({ id: String(item.ProductID), code: item.ProductCode, name: item.ShortName || item.ProductName })), { id: 'unplanned', code: 'UNPLANNED', name: '未排产产量' }];
        const rows = entities.map(entity => ({ ...entity, today: metric(), last: metric(), current: metric(), hourly: hours.map(hour => ({ hour: formatHour(parseScadaNo(hour.start)), ...metric() })) }));
        const rowMap = new Map(rows.map(item => [item.id, item]));
        const addStandard = (range, target, machineId, productId) => { target.standard += standardFor(data.schedules.get(machineId) ?? [], productMap, range, productId); };
        for (const machine of data.machines) {
            if (query.dimension === 'machine') {
                const row = rowMap.get(String(machine.MachineID));
                addStandard(query.today, row.today, machine.MachineID);
                addStandard(query.last, row.last, machine.MachineID);
                addStandard(query.current, row.current, machine.MachineID);
                hours.forEach((hour, index) => { const target = row.hourly[index]; if (target)
                    addStandard(hour, target, machine.MachineID); });
            }
            else
                for (const product of reportProducts) {
                    const row = rowMap.get(String(product.ProductID));
                    addStandard(query.today, row.today, machine.MachineID, product.ProductID);
                    addStandard(query.last, row.last, machine.MachineID, product.ProductID);
                    addStandard(query.current, row.current, machine.MachineID, product.ProductID);
                    hours.forEach((hour, index) => { const target = row.hourly[index]; if (target)
                        addStandard(hour, target, machine.MachineID, product.ProductID); });
                }
        }
        const contains = (range, value) => value >= range.start && value < range.end;
        for (const actual of data.actual) {
            const scheduled = scheduleAt(data.schedules.get(actual.MachineID) ?? [], parseScadaNo(actual.ScadaNO));
            const row = rowMap.get(query.dimension === 'machine' ? String(actual.MachineID) : String(scheduled?.ProductID ?? 'unplanned'));
            if (!row)
                continue;
            if (contains(query.today, actual.ScadaNO))
                row.today.actual += actual.Actual;
            if (contains(query.last, actual.ScadaNO))
                row.last.actual += actual.Actual;
            if (contains(query.current, actual.ScadaNO))
                row.current.actual += actual.Actual;
            const index = hours.findIndex(hour => contains(hour, actual.ScadaNO));
            const target = row.hourly[index];
            if (target)
                target.actual += actual.Actual;
        }
        for (const row of rows) {
            row.today = metric(row.today.standard, row.today.actual);
            row.last = metric(row.last.standard, row.last.actual);
            row.current = metric(row.current.standard, row.current.actual);
            row.hourly = row.hourly.map(item => ({ hour: item.hour, ...metric(item.standard, item.actual) }));
        }
        const sum = (values) => metric(values.reduce((n, item) => n + item.standard, 0), values.reduce((n, item) => n + item.actual, 0));
        const totals = { today: sum(rows.map(item => item.today)), last: sum(rows.map(item => item.last)), current: sum(rows.map(item => item.current)), hourly: hours.map((_, index) => ({ hour: rows[0]?.hourly[index]?.hour ?? '', ...sum(rows.map(item => item.hourly[index]).filter((item) => Boolean(item))) })) };
        return { dimension: query.dimension, area: query.area, rows, totals };
    }
    async getMachineContext(machineId, area, ranges) {
        const list = [ranges.today, ranges.last, ranges.current, ranges.hourly];
        const data = await this.load(area, { start: Math.min(...list.map(item => item.start)), end: Math.max(...list.map(item => item.end)) }, machineId);
        const report = this.buildReport({ ...ranges, dimension: 'machine', area }, data);
        const schedules = data.schedules.get(machineId) ?? [];
        const current = scheduleAt(schedules, parseScadaNo(ranges.current.end) - 60_000);
        const products = new Map(data.products.map(item => [item.ProductID, item]));
        const recentSchedules = schedules.filter(item => parseSqlDate(item.StartTime) >= parseScadaNo(ranges.hourly.start));
        if (current && !recentSchedules.some(item => item.ScheduleID === current.ScheduleID))
            recentSchedules.unshift(current);
        return { machine: report.rows[0] ?? null, currentProduct: current?.ProductID ? products.get(current.ProductID) ?? null : null,
            schedules: recentSchedules.map(item => ({ ...item, product: item.ProductID ? products.get(item.ProductID) ?? null : null })) };
    }
}
//# sourceMappingURL=production-analytics.js.map