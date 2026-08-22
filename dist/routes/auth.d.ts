import type { FastifyPluginAsync } from 'fastify';
import type { Pool } from 'mysql2/promise';
export declare const authRoutes: FastifyPluginAsync<{
    pool: Pool;
}>;
