import 'dotenv/config'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import mysql from 'mysql2/promise'

const root = fileURLToPath(new URL('../', import.meta.url))
const connection = await mysql.createConnection({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_SCADA_DATABASE,
  multipleStatements: true,
})

try {
  const migration = await readFile(new URL('../migrations/001-machine-types.sql', import.meta.url), 'utf8')
  await connection.query(migration)

  const cncIcon = await readFile(new URL('../../shinewayscada/src/assets/CNC60.png', import.meta.url))
  const m80Icon = await readFile(new URL('../../shinewayscada/src/assets/JG60.png', import.meta.url))
  await connection.execute(
    `UPDATE t_machine_type
        SET IconData = ?, IconMime = 'image/png', IconUpdatedAt = CURRENT_TIMESTAMP(6)
      WHERE Stype != 'M80' AND IconData IS NULL`,
    [cncIcon],
  )
  await connection.execute(
    `UPDATE t_machine_type
        SET IconData = ?, IconMime = 'image/png', IconUpdatedAt = CURRENT_TIMESTAMP(6)
      WHERE Stype = 'M80' AND IconData IS NULL`,
    [m80Icon],
  )

  const [rows] = await connection.query(
    `SELECT Stype, DisplayName, Status, OrderBy, IconMime,
            OCTET_LENGTH(IconData) AS IconBytes
       FROM t_machine_type
      ORDER BY Stype`,
  )
  console.log(JSON.stringify({ root, machineTypes: rows }, null, 2))
} finally {
  await connection.end()
}
