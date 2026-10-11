import fs from 'node:fs/promises'
import crypto from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'
import mysql from 'mysql2/promise'

dotenv.config()
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const common = {
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  multipleStatements: true,
}
const apply = async (database, file) => {
  const connection = await mysql.createConnection({ ...common, database })
  try {
    const sql = await fs.readFile(path.join(root, 'migrations', file), 'utf8')
    await connection.query(sql)
    process.stdout.write(`applied ${file} to ${database}\n`)
  } finally {
    await connection.end()
  }
}

await apply(process.env.DB_SCADA_DATABASE, '008-qr-quality.sql')
await apply(process.env.DB_CORE_DATABASE, '009-qr-permission.sql')

const hashPassword = (password) => {
  const salt = crypto.randomBytes(16)
  return `scrypt:${salt.toString('hex')}:${crypto.scryptSync(password, salt, 64).toString('hex')}`
}
const core = await mysql.createConnection({ ...common, database: process.env.DB_CORE_DATABASE })
try {
  await core.execute(`INSERT INTO t_user(UserNO,UserName,Password,DepartmentID,Sex,ProfessionalTitle,Position,WageGrade,Status,HireDate,HrNumber)
    SELECT 'SCAN-DEMO','扫码演示用户',?,NULL,NULL,NULL,'包装检验员',NULL,1,'2026-08-25',NULL
    WHERE NOT EXISTS(SELECT 1 FROM t_user WHERE UserNO='SCAN-DEMO')`, [hashPassword('Aa123456')])
  const [users] = await core.execute("SELECT UserID FROM t_user WHERE UserNO='SCAN-DEMO' LIMIT 1")
  if (users[0]) {
    await core.execute("INSERT INTO t_module_permission(UserID,ModuleKey,CanView,CanEdit) VALUES(?,'dashboard',1,0),(?,'qr-quality',1,0) ON DUPLICATE KEY UPDATE CanView=VALUES(CanView),CanEdit=VALUES(CanEdit)", [users[0].UserID, users[0].UserID])
  }
  process.stdout.write('ensured SCAN-DEMO user and permissions\n')
} finally {
  await core.end()
}
