import crypto from 'node:crypto'
import process from 'node:process'
import 'dotenv/config'
import mysql from 'mysql2/promise'

const input = await new Promise((resolve, reject) => {
  let value = ''
  process.stdin.setEncoding('utf8')
  process.stdin.on('data', (chunk) => { value += chunk })
  process.stdin.on('end', () => resolve(JSON.parse(value.replace(/^\uFEFF/, ''))))
  process.stdin.on('error', reject)
})

const hashPassword = (password) => {
  const salt = crypto.randomBytes(16)
  const hash = crypto.scryptSync(password, salt, 64)
  return `scrypt:${salt.toString('hex')}:${hash.toString('hex')}`
}

const db = await mysql.createConnection({
  host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: 'db_shineway',
})
try {
  await db.beginTransaction()
  for (const name of input.departments) {
    await db.execute('INSERT INTO t_department (DepartmentName) VALUES (?) ON DUPLICATE KEY UPDATE DepartmentName=VALUES(DepartmentName)', [name])
  }
  const [departments] = await db.query('SELECT ID, DepartmentName FROM t_department')
  const departmentIds = new Map(departments.map((row) => [row.DepartmentName, row.ID]))
  for (const user of input.users) {
    const departmentId = departmentIds.get(user.DepartmentName)
    if (!departmentId) throw new Error(`未知部门: ${user.DepartmentName} (${user.UserNO})`)
    await db.execute(
      `INSERT INTO t_user (UserNO, UserName, Password, DepartmentID, Sex, ProfessionalTitle, Position, WageGrade, Status, HireDate, HrNumber)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE UserName=VALUES(UserName), Password=VALUES(Password), DepartmentID=VALUES(DepartmentID), Sex=VALUES(Sex), ProfessionalTitle=VALUES(ProfessionalTitle), Position=VALUES(Position), WageGrade=VALUES(WageGrade), Status=VALUES(Status), HireDate=VALUES(HireDate), HrNumber=VALUES(HrNumber)`,
      [user.UserNO, user.UserName, hashPassword('Aa123456'), departmentId, user.Sex || null, user.ProfessionalTitle || null, user.Position || null, user.WageGrade || null, user.Status, user.HireDate, user.HrNumber || null],
    )
  }
  await db.commit()
  console.log(JSON.stringify({ departments: input.departments.length, users: input.users.length }))
} catch (error) {
  await db.rollback()
  throw error
} finally {
  await db.end()
}
