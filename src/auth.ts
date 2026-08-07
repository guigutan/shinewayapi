import crypto from 'node:crypto'
import type { FastifyReply, FastifyRequest } from 'fastify'
import type { Pool, RowDataPacket } from 'mysql2/promise'

export interface AuthUser { UserID: number; UserNO: string; UserName: string | null }
interface AuthRow extends RowDataPacket, AuthUser {}

export const hashPassword = (password: string): string => {
  const salt = crypto.randomBytes(16)
  return `scrypt:${salt.toString('hex')}:${crypto.scryptSync(password, salt, 64).toString('hex')}`
}

export const verifyPassword = (password: string, encoded: string | null): boolean => {
  if (!encoded) return false
  const [algorithm, saltHex, hashHex] = encoded.split(':')
  if (algorithm !== 'scrypt' || !saltHex || !hashHex) return password === encoded
  const actual = crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), 64)
  const expected = Buffer.from(hashHex, 'hex')
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected)
}

export const tokenHash = (token: string): string => crypto.createHash('sha256').update(token).digest('hex')

export const getAuthUser = async (request: FastifyRequest, pool: Pool): Promise<AuthUser | null> => {
  const header = request.headers.authorization
  if (!header?.startsWith('Bearer ')) return null
  const [rows] = await pool.execute<AuthRow[]>(
    `SELECT u.UserID, u.UserNO, u.UserName FROM t_auth_session s
      JOIN t_user u ON u.UserID=s.UserID
     WHERE s.TokenHash=? AND s.ExpiresAt>NOW() AND u.Status=1 LIMIT 1`,
    [tokenHash(header.slice(7))],
  )
  return rows[0] ?? null
}

export const requireAuth = (pool: Pool) => async (request: FastifyRequest, reply: FastifyReply) => {
  const user = await getAuthUser(request, pool)
  if (!user) return reply.status(401).send({ error: '请先登录' })
  ;(request as FastifyRequest & { authUser: AuthUser }).authUser = user
}

export const currentUser = (request: FastifyRequest): AuthUser => (
  (request as FastifyRequest & { authUser: AuthUser }).authUser
)
