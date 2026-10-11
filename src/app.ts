import cors from '@fastify/cors'
import helmet from '@fastify/helmet'
import Fastify, { type FastifyInstance } from 'fastify'
import { ZodError } from 'zod'
import type { DatabasePools } from './database.js'
import type { MachineRepositoryContract } from './repositories/machine-repository.js'
import type { AreaRepositoryContract } from './repositories/area-repository.js'
import type { MachineTypeRepositoryContract } from './repositories/machine-type-repository.js'
import type { ScadaRepositoryContract } from './repositories/scada-repository.js'
import type { ProductionAnalyticsRepository } from './repositories/production-analytics.js'
import { machineRoutes } from './routes/machines.js'
import { areaRoutes } from './routes/areas.js'
import { machineTypeRoutes } from './routes/machine-types.js'
import { scadaRoutes } from './routes/scada.js'
import { authRoutes } from './routes/auth.js'
import { adminUserRoutes } from './routes/admin-users.js'
import { reportRoutes } from './routes/reports.js'
import { attendanceRoutes } from './routes/attendance.js'
import { productionPlanningRoutes } from './routes/production-planning.js'
import { qrQualityRoutes } from './routes/qr-quality.js'
import { getAuthUser } from './auth.js'

export interface BuildAppOptions {
  corsOrigins: string[]
  pools: DatabasePools
  machineRepository: MachineRepositoryContract
  areaRepository?: AreaRepositoryContract
  machineTypeRepository?: MachineTypeRepositoryContract
  scadaRepository: ScadaRepositoryContract
  productionAnalyticsRepository?: ProductionAnalyticsRepository
  logger?: boolean
}

const isZodValidationError = (error: unknown): error is ZodError => (
  error instanceof ZodError
  || (
    typeof error === 'object'
    && error !== null
    && 'issues' in error
    && Array.isArray(error.issues)
  )
)

const getDatabaseErrorCode = (error: unknown): string | undefined => {
  if (typeof error !== 'object' || error === null || !('code' in error)) return undefined
  return typeof error.code === 'string' ? error.code : undefined
}

export const buildApp = async (options: BuildAppOptions): Promise<FastifyInstance> => {
  const app = Fastify({
    logger: options.logger ?? true,
    trustProxy: true,
    requestTimeout: 10_000,
    bodyLimit: 10 * 1024 * 1024,
  })

  await app.register(helmet)
  await app.register(cors, {
    origin: options.corsOrigins,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  })

  app.addHook('onRequest', async (request, reply) => {
    const path = request.url.split('?')[0] ?? ''
    const isPublicMachineTypeIcon = request.method === 'GET'
      && /^\/api\/machine-types\/[^/]+\/icon$/.test(path)
    if (isPublicMachineTypeIcon) return
    const moduleKey = path.startsWith('/api/admin/machines') ? 'machines'
      : path.startsWith('/api/machine-types') ? 'machine-types'
      : path.startsWith('/api/attendance') ? 'attendance'
      : path.startsWith('/api/reports') ? 'reports' : null
    if (!moduleKey) return
    const user = await getAuthUser(request, options.pools.core)
    if (!user) return reply.status(401).send({ error: '请先登录' })
    const edit = !['GET', 'HEAD', 'OPTIONS'].includes(request.method)
    const [rows] = await options.pools.core.execute<import('mysql2/promise').RowDataPacket[]>(
      'SELECT CanView,CanEdit FROM t_module_permission WHERE UserID=? AND ModuleKey=?',
      [user.UserID, moduleKey],
    )
    const allowed = edit ? Boolean(rows[0]?.['CanEdit']) : Boolean(rows[0]?.['CanView'])
    if (!allowed) return reply.status(403).send({ error: '没有该模块权限' })
  })

  app.get('/api/health', async (_request, reply) => {
    await Promise.all([
      options.pools.core.query('SELECT 1'),
      options.pools.scada.query('SELECT 1'),
      options.pools.attendance.query('SELECT 1'),
    ])
    return reply.send({ status: 'ok' })
  })

  app.setErrorHandler((error, _request, reply) => {
    if (isZodValidationError(error)) {
      return reply.status(400).send({
        error: '请求参数无效',
        details: error.issues,
      })
    }

    const databaseErrorCode = getDatabaseErrorCode(error)
    if (databaseErrorCode === 'LAYOUT_POSITION_INVALID' || databaseErrorCode === 'LAYOUT_POSITION_DUPLICATE') {
      return reply.status(409).send({ error: error instanceof Error ? error.message : '机台分布图位置无效' })
    }
    if (databaseErrorCode === 'ER_DUP_ENTRY') {
      return reply.status(409).send({ error: '编号、地址或同一时刻的排产记录已存在' })
    }

    app.log.error(error)
    return reply.status(500).send({ error: '服务器内部错误' })
  })

  await app.register(scadaRoutes, {
    prefix: '/api/scada',
    repository: options.scadaRepository,
    ...(options.productionAnalyticsRepository ? { analyticsRepository: options.productionAnalyticsRepository } : {}),
  })
  await app.register(authRoutes, { prefix: '/api/auth', pool: options.pools.core })
  await app.register(adminUserRoutes, { prefix: '/api/admin', pool: options.pools.core, oaPool: options.pools.oa })
  await app.register(productionPlanningRoutes, { prefix: '/api/admin/planning', corePool: options.pools.core, scadaPool: options.pools.scada })
  await app.register(qrQualityRoutes, { prefix: '/api', corePool: options.pools.core, scadaPool: options.pools.scada })
  await app.register(reportRoutes, { prefix: '/api/reports', oaPool: options.pools.oa })
  await app.register(attendanceRoutes, { prefix: '/api/attendance', corePool: options.pools.core, attendancePool: options.pools.attendance })
  await app.register(machineRoutes, {
    prefix: '/api/admin/machines',
    repository: options.machineRepository,
  })
  if (options.areaRepository) {
    await app.register(areaRoutes, {
      prefix: '/api/admin/areas',
      areaRepository: options.areaRepository,
    })
  }
  if (options.machineTypeRepository) {
    await app.register(machineTypeRoutes, {
      prefix: '/api/machine-types',
      repository: options.machineTypeRepository,
    })
  }

  return app
}
