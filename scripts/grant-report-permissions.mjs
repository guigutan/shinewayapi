import 'dotenv/config'
import mysql from 'mysql2/promise'

const connection = await mysql.createConnection({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_CORE_DATABASE,
})
try {
  await connection.execute("INSERT INTO t_module_permission (UserID,ModuleKey,CanView,CanEdit) SELECT UserID,'reports',1,0 FROM t_user ON DUPLICATE KEY UPDATE CanView=1,CanEdit=0")
  const [rows] = await connection.query("SELECT COUNT(*) total,SUM(CanView=1) enabled FROM t_module_permission WHERE ModuleKey='reports'")
  console.log(rows[0])
} finally {
  await connection.end()
}
