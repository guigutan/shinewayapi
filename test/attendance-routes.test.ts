import Fastify, { type FastifyInstance } from 'fastify'
import type { Pool, RowDataPacket } from 'mysql2/promise'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { attendanceRoutes } from '../src/routes/attendance.js'

describe('attendance unmatched fingerprints', () => {
  let app: FastifyInstance
  let attendanceQuery: ReturnType<typeof vi.fn>
  let coreQuery: ReturnType<typeof vi.fn>

  beforeEach(async () => {
    attendanceQuery = vi.fn()
      .mockResolvedValueOnce([[{ startTime: '2026-07-24 10:00:00', endTime: '2026-08-24 10:00:00' }]])
      .mockResolvedValueOnce([[
        { hrNumber: '15646', punchCount: 8, firstPunchTime: '2026-08-01 08:00:00', lastPunchTime: '2026-08-23 18:00:00' },
        { hrNumber: '15633', punchCount: 5, firstPunchTime: '2026-08-02 08:00:00', lastPunchTime: '2026-08-22 18:00:00' },
      ]])
    coreQuery = vi.fn().mockResolvedValue([[{ hrNumber: '15633' }]])
    app = Fastify({ logger: false })
    await app.register(attendanceRoutes, {
      corePool: { query: coreQuery } as unknown as Pool,
      attendancePool: { query: attendanceQuery } as unknown as Pool,
    })
  })

  afterEach(async () => { await app.close() })

  it('returns fingerprints punched in the last month but absent from users', async () => {
    const response = await app.inject({ method: 'GET', url: '/unmatched-fingerprints' })
    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      data: [{
        hrNumber: '15646', punchCount: 8,
        firstPunchTime: '2026-08-01 08:00:00', lastPunchTime: '2026-08-23 18:00:00',
      }],
      meta: { startTime: '2026-07-24 10:00:00', endTime: '2026-08-24 10:00:00', total: 1 },
    })
    expect(attendanceQuery).toHaveBeenCalledTimes(2)
    expect(coreQuery).toHaveBeenCalledTimes(1)
  })
})
