import { z } from 'zod';
const scadaNoSchema = z.coerce.number().int().min(200001010000).max(999912312359);
const rangeSchema = z.object({
    start: scadaNoSchema,
    end: scadaNoSchema,
}).refine(({ start, end }) => end > start, {
    message: 'end 必须大于 start',
    path: ['end'],
});
export const scadaRoutes = async (app, options) => {
    app.get('/dashboard', async (request, reply) => {
        const query = z.object({
            scadaNo: scadaNoSchema,
            area: z.string().trim().min(1).max(50),
            todayStart: scadaNoSchema,
            todayEnd: scadaNoSchema,
            lastStart: scadaNoSchema,
            lastEnd: scadaNoSchema,
            currentStart: scadaNoSchema,
            currentEnd: scadaNoSchema,
        }).parse(request.query);
        if (!options.repository.getProductionTotals) {
            return reply.status(501).send({ error: '看板快照接口尚未配置' });
        }
        const [machines, totals] = await Promise.all([
            options.repository.getMachineStatuses(query.scadaNo, query.area),
            options.repository.getProductionTotals({
                todayStart: query.todayStart,
                todayEnd: query.todayEnd,
                lastStart: query.lastStart,
                lastEnd: query.lastEnd,
                currentStart: query.currentStart,
                currentEnd: query.currentEnd,
            }, query.area),
        ]);
        return reply.send({ data: { machines, totals } });
    });
    app.get('/machines/status', async (request, reply) => {
        const query = z.object({
            scadaNo: scadaNoSchema,
            area: z.string().trim().min(1).max(50),
        }).parse(request.query);
        const data = await options.repository.getMachineStatuses(query.scadaNo, query.area);
        return reply.send({ data });
    });
    app.get('/production/total', async (request, reply) => {
        const query = rangeSchema.and(z.object({
            area: z.string().trim().min(1).max(50),
        })).parse(request.query);
        const total = await options.repository.getTotalProduction(query.start, query.end, query.area);
        return reply.send({ data: { total } });
    });
    app.get('/machines/:machineId/production/hourly', async (request, reply) => {
        const params = z.object({
            machineId: z.coerce.number().int().positive(),
        }).parse(request.params);
        const query = rangeSchema.parse(request.query);
        const data = await options.repository.getHourlyProduction(params.machineId, query.start, query.end);
        return reply.send({ data });
    });
};
//# sourceMappingURL=scada.js.map