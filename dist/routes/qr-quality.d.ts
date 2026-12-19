import type { FastifyPluginAsync } from 'fastify';
import type { Pool } from 'mysql2/promise';
export declare const qrQualityRoutes: FastifyPluginAsync<{
    corePool: Pool;
    scadaPool: Pool;
}>;
