import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'
import type { MachineTypeRepositoryContract } from '../repositories/machine-type-repository.js'

const stypeSchema = z.string().trim().min(1).max(30)
const paramsSchema = z.object({ stype: stypeSchema })
const mutationSchema = z.object({
  Stype: stypeSchema,
  DisplayName: z.string().trim().min(1).max(100),
  Status: z.number().int().min(0).max(1).default(1),
  OrderBy: z.number().int().default(0),
})
const updateSchema = mutationSchema.omit({ Stype: true })
const iconSchema = z.object({
  mime: z.enum(['image/png', 'image/jpeg', 'image/webp', 'image/gif']),
  base64: z.string().min(1).max(2_800_000),
})

export interface MachineTypeRoutesOptions {
  repository: MachineTypeRepositoryContract
}

export const machineTypeRoutes: FastifyPluginAsync<MachineTypeRoutesOptions> = async (app, options) => {
  app.get('/', async (request, reply) => {
    const query = z.object({ active: z.enum(['true', 'false']).optional() }).parse(request.query)
    return reply.send({ data: await options.repository.list(query.active === 'true') })
  })

  app.post('/', async (request, reply) => {
    const input = mutationSchema.parse(request.body)
    return reply.status(201).send({ data: await options.repository.create(input) })
  })

  app.put('/:stype', async (request, reply) => {
    const { stype } = paramsSchema.parse(request.params)
    const item = await options.repository.update(stype, updateSchema.parse(request.body))
    if (!item) return reply.status(404).send({ error: '设备类型不存在' })
    return reply.send({ data: item })
  })

  app.delete('/:stype', async (request, reply) => {
    const { stype } = paramsSchema.parse(request.params)
    const changed = await options.repository.deactivate(stype)
    if (!changed) return reply.status(404).send({ error: '设备类型不存在' })
    return reply.status(204).send()
  })

  app.put('/:stype/icon', { bodyLimit: 3_000_000 }, async (request, reply) => {
    const { stype } = paramsSchema.parse(request.params)
    const input = iconSchema.parse(request.body)
    const data = Buffer.from(input.base64, 'base64')
    if (data.length === 0 || data.length > 2_000_000) {
      return reply.status(400).send({ error: '图标大小必须在 2MB 以内' })
    }
    const item = await options.repository.updateIcon(stype, { mime: input.mime, data })
    if (!item) return reply.status(404).send({ error: '设备类型不存在' })
    return reply.send({ data: item })
  })

  app.get('/:stype/icon', async (request, reply) => {
    const { stype } = paramsSchema.parse(request.params)
    const icon = await options.repository.getIcon(stype)
    if (!icon) return reply.status(404).send({ error: '设备类型图标不存在' })
    return reply
      .header('Content-Type', icon.mime)
      .header('Cache-Control', 'public, max-age=31536000, immutable')
      .send(icon.data)
  })
}
