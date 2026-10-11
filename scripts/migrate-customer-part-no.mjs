import path from 'node:path'
import fs from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'
import mysql from 'mysql2/promise'

dotenv.config()
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const connection = await mysql.createConnection({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_SCADA_DATABASE,
  multipleStatements: true,
})
try {
  const sql = await fs.readFile(path.join(root, 'migrations', '010-product-customer-part-no.sql'), 'utf8')
  await connection.query(sql)
  process.stdout.write('applied 010-product-customer-part-no.sql\n')
} finally {
  await connection.end()
}
