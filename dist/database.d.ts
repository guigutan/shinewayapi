import { type Pool } from 'mysql2/promise';
import sql from 'mssql';
import type { AppConfig } from './config.js';
export interface DatabasePools {
    core: Pool;
    scada: Pool;
    attendance: Pool;
    oa: sql.ConnectionPool;
}
export declare const createDatabasePools: (appConfig: AppConfig) => DatabasePools;
export declare const closeDatabasePools: (pools: DatabasePools) => Promise<void>;
