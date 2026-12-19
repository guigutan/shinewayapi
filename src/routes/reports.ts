import type { FastifyPluginAsync } from 'fastify'
import sql from 'mssql'
import { z } from 'zod'

const reportTypes = ['leave', 'group-leave', 'group-overtime', 'travel', 'sign-card'] as const
const filtersSchema = z.object({
  type: z.enum(reportTypes),
  name: z.string().trim().max(100).default(''),
  workCode: z.string().trim().max(50).default(''),
  startDate: z.iso.date(),
  endDate: z.iso.date(),
}).refine((value) => value.startDate <= value.endDate, { message: '开始日期不能晚于结束日期' })

const common = `
  wrb.requestid AS requestId, hr.workcode AS workCode, hr.lastname AS name,
  COALESCE(NULLIF(hr.companystartdate,''), hr.startdate) AS hireDate,
  wrb.createdate + ' ' + wrb.createtime AS createdAt,
  COALESCE(wnb.nodename, CASE WHEN wrb.currentnodetype=3 THEN N'归档' ELSE wrb.status END) AS currentNode
`

export const reportQueries: Record<typeof reportTypes[number], string> = {
  leave: `SELECT ${common}, m.qrq AS startDate,m.qsj AS startTime,m.zrq AS endDate,m.zsj AS endTime,
    m.gjt AS days,m.gjs AS hours,m.gjf AS minutes,CAST(m.qjsy AS nvarchar(max)) AS reason
    FROM formtable_main_2 m JOIN workflow_requestbase wrb ON wrb.requestid=m.requestId
    LEFT JOIN workflow_nodebase wnb ON wnb.id=wrb.currentnodeid LEFT JOIN HrmResource hr ON hr.id=m.qjr
    WHERE ISNULL(wrb.deleted,0)=0 AND m.qrq<=@endDate AND m.zrq>=@startDate`,
  'group-leave': `SELECT ${common}, d.qjrqq AS startDate,d.qjsjq AS startTime,d.qjrqz AS endDate,d.qjsjz AS endTime,
    d.gjt AS days,d.gjs AS hours,d.gjf AS minutes,si.selectname AS leaveType,CAST(d.bz AS nvarchar(max)) AS reason
    FROM formtable_main_38 m JOIN formtable_main_38_dt1 d ON d.mainid=m.id
    JOIN workflow_requestbase wrb ON wrb.requestid=m.requestId LEFT JOIN workflow_nodebase wnb ON wnb.id=wrb.currentnodeid
    LEFT JOIN HrmResource hr ON hr.id=d.qjr
    LEFT JOIN workflow_selectitem si ON si.fieldid=6993 AND si.selectvalue=d.qjsy
    WHERE ISNULL(wrb.deleted,0)=0 AND d.qjrqq<=@endDate AND d.qjrqz>=@startDate`,
  'group-overtime': `SELECT ${common}, d.jbrqs AS startDate,d.jbsjs AS startTime,d.jbrqz AS endDate,d.jbsjz AS endTime,
    d.ljxs AS hours,CAST(d.jbyyjnr AS nvarchar(max)) AS reason,CAST(d.bz AS nvarchar(max)) AS remark
    FROM formtable_main_4 m JOIN formtable_main_4_dt1 d ON d.mainid=m.id
    JOIN workflow_requestbase wrb ON wrb.requestid=m.requestId LEFT JOIN workflow_nodebase wnb ON wnb.id=wrb.currentnodeid
    LEFT JOIN HrmResource hr ON hr.id=d.xm WHERE ISNULL(wrb.deleted,0)=0 AND d.jbrqs<=@endDate AND d.jbrqz>=@startDate`,
  travel: `SELECT ${common}, m.ksrq AS startDate,m.kssj AS startTime,m.jsrq AS endDate,m.jssj AS endTime,
    m.ts AS days,m.xs AS hours,CAST(m.ccsy AS nvarchar(max)) AS reason,m.ccdd AS destination,
    STUFF((SELECT N',' + companion.lastname
      FROM HrmResource companion
      WHERE CHARINDEX(',' + CONVERT(varchar(20),companion.id) + ',',
        ',' + REPLACE(CAST(m.txry AS varchar(max)),' ','') + ',') > 0
      ORDER BY CHARINDEX(',' + CONVERT(varchar(20),companion.id) + ',',
        ',' + REPLACE(CAST(m.txry AS varchar(max)),' ','') + ',')
      FOR XML PATH(''),TYPE).value('.','nvarchar(max)'),1,1,N'') AS companions
    FROM formtable_main_8 m JOIN workflow_requestbase wrb ON wrb.requestid=m.requestId
    LEFT JOIN workflow_nodebase wnb ON wnb.id=wrb.currentnodeid LEFT JOIN HrmResource hr ON hr.id=m.ry
    WHERE ISNULL(wrb.deleted,0)=0 AND m.ksrq<=@endDate AND m.jsrq>=@startDate`,
  'sign-card': `SELECT ${common}, d.detail_signdate AS signDate,NULLIF(RTRIM(d.detail_scheduletime),'') AS scheduleTime,
    NULLIF(RTRIM(d.detail_signtime),'') AS signTime,NULLIF(RTRIM(d.detail_atteStatus),'') AS attendanceStatus,
    signCategory.selectname AS signCategory,makeupType.selectname AS makeupType,
    CAST(m.ycyy AS nvarchar(max)) AS reason,d.dqjd AS currentStage
    FROM formtable_main_7 m JOIN formtable_main_7_dt1 d ON d.mainid=m.id
    JOIN workflow_requestbase wrb ON wrb.requestid=m.requestId LEFT JOIN workflow_nodebase wnb ON wnb.id=wrb.currentnodeid
    LEFT JOIN HrmResource hr ON hr.id=d.mxbxm
    LEFT JOIN workflow_selectitem signCategory ON signCategory.fieldid=5991 AND signCategory.selectvalue=d.qklb
    LEFT JOIN workflow_selectitem makeupType ON makeupType.fieldid=5878 AND makeupType.selectvalue=d.detail_signtype
    WHERE ISNULL(wrb.deleted,0)=0 AND d.detail_signdate>=@startDate AND d.detail_signdate<=@endDate`,
}

export const reportRoutes: FastifyPluginAsync<{ oaPool: sql.ConnectionPool }> = async (app, { oaPool }) => {
  app.get('/', async (request) => {
    const filters = filtersSchema.parse(request.query)
    if (!oaPool.connected) await oaPool.connect()
    const result = await oaPool.request()
      .input('startDate', sql.VarChar(10), filters.startDate)
      .input('endDate', sql.VarChar(10), filters.endDate)
      .input('name', sql.NVarChar(100), filters.name)
      .input('workCode', sql.VarChar(50), filters.workCode)
      .query(`${reportQueries[filters.type]}
        AND (@name='' OR hr.lastname = @name)
        AND (@workCode='' OR hr.workcode = @workCode)
        ORDER BY wrb.createdate DESC,wrb.createtime DESC,wrb.requestid DESC`)
    return { data: result.recordset }
  })
}
