import cors from '@fastify/cors'
import helmet from '@fastify/helmet'
import Fastify, { type FastifyInstance } from 'fastify'
import { ZodError } from 'zod'
import type { DatabasePools } from './database.js'
import type { MachineRepositoryContract } from './repositories/machine-repository.js'
import type { ScadaRepositoryContract } from './repositories/scada-repository.js'
import { machineRoutes } from './routes/machines.js'
import { scadaRoutes } from './routes/scada.js'

export interface BuildAppOptions {
  corsOrigins: string[]
  pools: DatabasePools
  machineRepository: MachineRepositoryContract
  scadaRepository: ScadaRepositoryContract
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
  })

  await app.register(helmet)
  await app.register(cors, {
    origin: options.corsOrigins,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  })

  app.get('/api/health', async (_request, reply) => {
    await Promise.all([
      options.pools.core.query('SELECT 1'),
      options.pools.scada.query('SELECT 1'),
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
    if (databaseErrorCode === 'ER_DUP_ENTRY') {
      return reply.status(409).send({ error: '机台编号或 MAC 地址已存在' })
    }

    app.log.error(error)
    return reply.status(500).send({ error: '服务器内部错误' })
  })

  await app.register(scadaRoutes, {
    prefix: '/api/scada',
    repository: options.scadaRepository,
  })
  await app.register(machineRoutes, {
    prefix: '/api/admin/machines',
    repository: options.machineRepository,
  })

  return app
}
