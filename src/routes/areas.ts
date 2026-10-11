import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'
import type { AreaRepositoryContract } from '../repositories/area-repository.js'

const areaIdSchema = z.object({
  areaId: z.coerce.number().int().positive(),
})

const areaMutationSchema = z.object({
  AreaName: z.string().trim().min(1).max(50),
  MapRows: z.number().int().min(0).max(200).default(0),
  MapCols: z.number().int().min(0).max(200).default(0),
  GapX: z.number().int().min(0).max(200).default(12),
  GapY: z.number().int().min(0).max(200).default(12),
  EmptyRowHeight: z.number().int().min(0).max(400).default(24),
  EmptyColWidth: z.number().int().min(0).max(400).default(24),
  OrderBy: z.number().int().default(0),
  Status: z.number().int().min(0).max(1).default(1),
  operator: z.string().trim().min(1).max(50).default('shinewayit'),
})

export interface AreaRoutesOptions {
  areaRepository: AreaRepositoryContract
}

export const areaRoutes: FastifyPluginAsync<AreaRoutesOptions> = async (app, options) => {
  app.get('/', async (request, reply) => {
    const query = z.object({ active: z.enum(['true', 'false']).optional() }).parse(request.query)
    return reply.send({ data: await options.areaRepository.list(query.active !== 'false') })
  })

  app.post('/', async (request, reply) => {
    const input = areaMutationSchema.parse(request.body)
    const existing = await options.areaRepository.findByName(input.AreaName)
    if (existing) return reply.status(409).send({ error: `区域“${input.AreaName}”已存在` })
    return reply.status(201).send({ data: await options.areaRepository.create(input) })
  })

  app.put('/:areaId', async (request, reply) => {
    const { areaId } = areaIdSchema.parse(request.params)
    const input = areaMutationSchema.parse(request.body)
    const sameName = await options.areaRepository.findByName(input.AreaName)
    if (sameName && sameName.AreaID !== areaId) {
      return reply.status(409).send({ error: `区域“${input.AreaName}”已存在` })
    }
    const area = await options.areaRepository.update(areaId, input)
    if (!area) return reply.status(404).send({ error: '区域不存在' })
    return reply.send({ data: area })
  })

  app.delete('/:areaId', async (request, reply) => {
    const { areaId } = areaIdSchema.parse(request.params)
    const body = z.object({
      operator: z.string().trim().min(1).max(50).default('shinewayit'),
    }).default({ operator: 'shinewayit' }).parse(request.body)
    const area = await options.areaRepository.findById(areaId)
    if (!area) return reply.status(404).send({ error: '区域不存在' })
    if (area.MachineCount > 0) {
      return reply.status(409).send({ error: `区域“${area.AreaName}”下还有 ${area.MachineCount} 台启用机台，请先调整这些机台的区域` })
    }
    await options.areaRepository.deactivate(areaId, body.operator)
    return reply.status(204).send()
  })
}
