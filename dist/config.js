import 'dotenv/config';
import { z } from 'zod';
const configSchema = z.object({
    HOST: z.string().min(1).default('0.0.0.0'),
    PORT: z.coerce.number().int().min(1).max(65_535).default(7003),
    CORS_ORIGINS: z.string().default('http://localhost:5173,http://localhost:5174'),
    DB_HOST: z.string().min(1),
    DB_PORT: z.coerce.number().int().min(1).max(65_535).default(3306),
    DB_USER: z.string().min(1),
    DB_PASSWORD: z.string(),
    DB_CORE_DATABASE: z.string().min(1).default('db_shineway'),
    DB_SCADA_DATABASE: z.string().min(1).default('db_shinewayscada'),
    DB_ATTENDANCE_DATABASE: z.string().min(1).default('db_shinewayattendance'),
    DB_CONNECTION_LIMIT: z.coerce.number().int().min(1).max(100).default(10),
    OA_DB_HOST: z.string().min(1),
    OA_DB_PORT: z.coerce.number().int().min(1).max(65_535).default(1433),
    OA_DB_USER: z.string().min(1),
    OA_DB_PASSWORD: z.string(),
    OA_DB_DATABASE: z.string().min(1).default('ecology'),
});
const parsed = configSchema.safeParse(process.env);
if (!parsed.success) {
    throw new Error(`环境变量配置无效：${z.prettifyError(parsed.error)}`);
}
export const config = {
    ...parsed.data,
    corsOrigins: parsed.data.CORS_ORIGINS
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
};
//# sourceMappingURL=config.js.map