import type { FastifyPluginAsync } from 'fastify';
import type { Pool } from 'mysql2/promise';
import type sql from 'mssql';
export declare const adminUserRoutes: FastifyPluginAsync<{
    pool: Pool;
    oaPool: sql.ConnectionPool;
}>;
