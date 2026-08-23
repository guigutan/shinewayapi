import type { FastifyPluginAsync } from 'fastify';
import type { Pool } from 'mysql2/promise';
export declare const productionPlanningRoutes: FastifyPluginAsync<{
    corePool: Pool;
    scadaPool: Pool;
}>;
