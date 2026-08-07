import crypto from 'node:crypto'
import type { FastifyPluginAsync } from 'fastify'
import type { Pool, RowDataPacket } from 'mysql2/promise'
import { z } from 'zod'
import { currentUser, hashPassword, requireAuth, tokenHash, verifyPassword } from '../auth.js'

interface LoginRow extends RowDataPacket { UserID:number; UserNO:string; UserName:string|null; Password:string|null; Status:number }
export const authRoutes: FastifyPluginAsync<{pool:Pool}> = async (app, { pool }) => {
  app.post('/login', async (request, reply) => {
    const body=z.object({UserNO:z.string().trim().min(1),Password:z.string().min(1)}).parse(request.body)
    const [rows]=await pool.execute<LoginRow[]>('SELECT UserID,UserNO,UserName,Password,Status FROM t_user WHERE UserNO=? LIMIT 1',[body.UserNO])
    const user=rows[0]
    if(!user || user.Status!==1 || !verifyPassword(body.Password,user.Password)) return reply.status(401).send({error:'工号或密码错误'})
    const token=crypto.randomBytes(32).toString('base64url')
    await pool.execute('INSERT INTO t_auth_session(TokenHash,UserID,ExpiresAt) VALUES(?,?,DATE_ADD(NOW(),INTERVAL 12 HOUR))',[tokenHash(token),user.UserID])
    return {data:{token,user:{UserID:user.UserID,UserNO:user.UserNO,UserName:user.UserName}}}
  })
  app.get('/me',{preHandler:requireAuth(pool)},async(request)=>({data:currentUser(request)}))
  app.post('/logout',{preHandler:requireAuth(pool)},async(request,reply)=>{
    const token=request.headers.authorization!.slice(7);await pool.execute('DELETE FROM t_auth_session WHERE TokenHash=?',[tokenHash(token)]);return reply.status(204).send()
  })
  app.put('/password',{preHandler:requireAuth(pool)},async(request,reply)=>{
    const body=z.object({currentPassword:z.string().min(1),newPassword:z.string().min(8).max(100)}).parse(request.body)
    const user=currentUser(request);const [rows]=await pool.execute<LoginRow[]>('SELECT Password FROM t_user WHERE UserID=?',[user.UserID])
    if(!verifyPassword(body.currentPassword,rows[0]?.Password??null)) return reply.status(400).send({error:'当前密码错误'})
    await pool.execute('UPDATE t_user SET Password=? WHERE UserID=?',[hashPassword(body.newPassword),user.UserID]);await pool.execute('DELETE FROM t_auth_session WHERE UserID=?',[user.UserID]);return reply.status(204).send()
  })
}
