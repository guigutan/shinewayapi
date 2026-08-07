import mysql, { type Pool } from 'mysql2/promise'
import sql from 'mssql'
import type { AppConfig } from './config.js'

export interface DatabasePools {
  core: Pool
  scada: Pool
  attendance: Pool
  oa: sql.ConnectionPool
}

const createPool = (appConfig: AppConfig, database: string): Pool => mysql.createPool({
  host: appConfig.DB_HOST,
  port: appConfig.DB_PORT,
  user: appConfig.DB_USER,
  password: appConfig.DB_PASSWORD,
  database,
  waitForConnections: true,
  connectionLimit: appConfig.DB_CONNECTION_LIMIT,
  queueLimit: 0,
  enableKeepAlive: true,
  keepAliveInitialDelay: 0,
  dateStrings: true,
  decimalNumbers: true,
  supportBigNumbers: true,
  bigNumberStrings: false,
})

export const createDatabasePools = (appConfig: AppConfig): DatabasePools => ({
  core: createPool(appConfig, appConfig.DB_CORE_DATABASE),
  scada: createPool(appConfig, appConfig.DB_SCADA_DATABASE),
  attendance: createPool(appConfig, appConfig.DB_ATTENDANCE_DATABASE),
  oa: new sql.ConnectionPool({
    server: appConfig.OA_DB_HOST,
    port: appConfig.OA_DB_PORT,
    user: appConfig.OA_DB_USER,
    password: appConfig.OA_DB_PASSWORD,
    database: appConfig.OA_DB_DATABASE,
    options: { encrypt: false, trustServerCertificate: true },
    pool: { min: 0, max: 10, idleTimeoutMillis: 30_000 },
    requestTimeout: 30_000,
  }),
})

export const closeDatabasePools = async (pools: DatabasePools): Promise<void> => {
  await Promise.all([pools.core.end(), pools.scada.end(), pools.attendance.end(), pools.oa.close()])
}
