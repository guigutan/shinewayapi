import 'dotenv/config'
import sql from 'mssql'

const pool = await sql.connect({
  server: process.env.OA_DB_HOST,
  port: Number(process.env.OA_DB_PORT),
  user: process.env.OA_DB_USER,
  password: process.env.OA_DB_PASSWORD,
  database: process.env.OA_DB_DATABASE,
  options: { encrypt: false, trustServerCertificate: true },
})

try {
  const result = await pool.request().query(`
    SELECT TOP 100 id, workflowname, formid
    FROM workflow_base
    WHERE workflowname LIKE N'%请假%'
       OR workflowname LIKE N'%加班%'
       OR workflowname LIKE N'%出差%'
       OR workflowname LIKE N'%签卡%'
    ORDER BY workflowname
  `)
  console.log(JSON.stringify(result.recordset, null, 2))
} finally {
  await pool.close()
}
