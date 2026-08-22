import type { FastifyPluginAsync } from 'fastify';
import sql from 'mssql';
declare const reportTypes: readonly ['leave', 'group-leave', 'group-overtime', 'travel', 'sign-card'];
export declare const reportQueries: Record<typeof reportTypes[number], string>;
export declare const reportRoutes: FastifyPluginAsync<{
    oaPool: sql.ConnectionPool;
}>;
export {};
