import { z } from 'zod';
const machineIdSchema = z.object({
    machineId: z.coerce.number().int().positive(),
});
const nullableText = (max) => z.union([
    z.string().trim().max(max),
    z.null(),
]).optional().transform((value) => value || null);
const nullableInteger = z.union([
    z.number().int(),
    z.null(),
]).optional().transform((value) => value ?? null);
const machinePayloadSchema = z.object({
    MachineNO: z.string().trim().min(1).max(50),
    ShortName: nullableText(100),
    FullName: nullableText(200),
    Brand: nullableText(50),
    Model: nullableText(50),
    Detail: nullableText(512),
    Area: z.string().trim().min(1).max(30).default('未知'),
    Stype: z.string().trim().min(1).max(30).default('未知'),
    OutDate: z.union([
        z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        z.null(),
    ]).optional().transform((value) => value ?? null),
    Status: z.number().int().min(0).max(1).default(1),
    MacAddr: nullableText(50),
    IpAddr: nullableText(50),
    PortNum: nullableInteger.refine((value) => value === null || (value >= 1 && value <= 65_535), {
        message: '端口号必须在 1 到 65535 之间',
    }),
    OrderBy: z.number().int().default(0),
    trCount: z.number().int().min(0).default(0),
    tdCount: z.number().int().min(0).default(0),
    rowIndex: z.number().int().min(0).default(0),
    colIndex: z.number().int().min(0).default(0),
    tempItem: nullableText(255),
    tempOneToMany: z.number().int().min(1).default(1),
    operator: z.string().trim().min(1).max(50).default('shinewayit'),
});
const listQuerySchema = z.object({
    page: z.coerce.number().int().positive().default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
    search: z.string().trim().max(100).optional(),
    area: z.string().trim().max(30).optional(),
    status: z.coerce.number().int().min(0).max(1).optional(),
});
export const machineRoutes = async (app, options) => {
    app.get('/', async (request, reply) => {
        const query = listQuerySchema.parse(request.query);
        const result = await options.repository.list(query);
        return reply.send({
            data: result.items,
            meta: {
                page: query.page,
                pageSize: query.pageSize,
                total: result.total,
                pageCount: Math.ceil(result.total / query.pageSize),
            },
        });
    });
    app.get('/:machineId', async (request, reply) => {
        const { machineId } = machineIdSchema.parse(request.params);
        const machine = await options.repository.findById(machineId);
        if (!machine)
            return reply.status(404).send({ error: '机台不存在' });
        return reply.send({ data: machine });
    });
    app.post('/', async (request, reply) => {
        const input = machinePayloadSchema.parse(request.body);
        const machine = await options.repository.create(input);
        return reply.status(201).send({ data: machine });
    });
    app.put('/:machineId', async (request, reply) => {
        const { machineId } = machineIdSchema.parse(request.params);
        const input = machinePayloadSchema.parse(request.body);
        const machine = await options.repository.update(machineId, input);
        if (!machine)
            return reply.status(404).send({ error: '机台不存在' });
        return reply.send({ data: machine });
    });
    app.delete('/:machineId', async (request, reply) => {
        const { machineId } = machineIdSchema.parse(request.params);
        const body = z.object({
            operator: z.string().trim().min(1).max(50).default('shinewayit'),
        }).default({ operator: 'shinewayit' }).parse(request.body);
        const changed = await options.repository.deactivate(machineId, body.operator);
        if (!changed)
            return reply.status(404).send({ error: '机台不存在' });
        return reply.status(204).send();
    });
};
//# sourceMappingURL=machines.js.map