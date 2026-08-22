import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Pool } from 'mysql2/promise';
export interface AuthUser {
    UserID: number;
    UserNO: string;
    UserName: string | null;
}
export declare const hashPassword: (password: string) => string;
export declare const verifyPassword: (password: string, encoded: string | null) => boolean;
export declare const tokenHash: (token: string) => string;
export declare const getAuthUser: (request: FastifyRequest, pool: Pool) => Promise<AuthUser | null>;
export declare const requireAuth: (pool: Pool) => (request: FastifyRequest, reply: FastifyReply) => Promise<undefined>;
export declare const currentUser: (request: FastifyRequest) => AuthUser;
