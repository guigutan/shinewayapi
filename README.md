# Shineway API

基于 Node.js 24、Fastify 和严格 TypeScript 的 Shineway API，直接访问 MariaDB 中的业务表。

## 本地开发

```powershell
Copy-Item .env.example .env
npm ci
npm run typecheck
npm test
npm run dev
```

默认监听 `http://0.0.0.0:7003`。

## API

- `GET /api/health`
- `GET /api/scada/machines/status`
- `GET /api/scada/production/total`
- `GET /api/scada/machines/:machineId/production/hourly`
- `GET /api/admin/machines`
- `GET /api/admin/machines/:machineId`
- `POST /api/admin/machines`
- `PUT /api/admin/machines/:machineId`
- `DELETE /api/admin/machines/:machineId`（停用机台，不物理删除）

所有业务 SQL 都使用参数绑定；管理接口仅操作 `db_shinewayscada.t_machine`。
