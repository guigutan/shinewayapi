import mysql, { type Pool } from 'mysql2/promise'
import type { AppConfig } from './config.js'

export interface DatabasePools {
  core: Pool
  scada: Pool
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
})

export const closeDatabasePools = async (pools: DatabasePools): Promise<void> => {
  await Promise.all([pools.core.end(), pools.scada.end()])
}
