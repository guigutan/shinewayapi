import crypto from 'node:crypto';
export const hashPassword = (password) => {
    const salt = crypto.randomBytes(16);
    return `scrypt:${salt.toString('hex')}:${crypto.scryptSync(password, salt, 64).toString('hex')}`;
};
export const verifyPassword = (password, encoded) => {
    if (!encoded)
        return false;
    const [algorithm, saltHex, hashHex] = encoded.split(':');
    if (algorithm !== 'scrypt' || !saltHex || !hashHex)
        return password === encoded;
    const actual = crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), 64);
    const expected = Buffer.from(hashHex, 'hex');
    return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
};
export const tokenHash = (token) => crypto.createHash('sha256').update(token).digest('hex');
export const getAuthUser = async (request, pool) => {
    const header = request.headers.authorization;
    if (!header?.startsWith('Bearer '))
        return null;
    const [rows] = await pool.execute(`SELECT u.UserID, u.UserNO, u.UserName FROM t_auth_session s
      JOIN t_user u ON u.UserID=s.UserID
     WHERE s.TokenHash=? AND s.ExpiresAt>NOW() AND u.Status=1 LIMIT 1`, [tokenHash(header.slice(7))]);
    return rows[0] ?? null;
};
export const requireAuth = (pool) => async (request, reply) => {
    const user = await getAuthUser(request, pool);
    if (!user)
        return reply.status(401).send({ error: '请先登录' });
    request.authUser = user;
};
export const currentUser = (request) => (request.authUser);
//# sourceMappingURL=auth.js.map