import { buildApp } from './app.js';
import { config } from './config.js';
import { closeDatabasePools, createDatabasePools } from './database.js';
import { MachineRepository } from './repositories/machine-repository.js';
import { AreaRepository } from './repositories/area-repository.js';
import { MachineTypeRepository } from './repositories/machine-type-repository.js';
import { ScadaRepository } from './repositories/scada-repository.js';
import { ProductionAnalyticsRepository } from './repositories/production-analytics.js';
const pools = createDatabasePools(config);
const app = await buildApp({
    corsOrigins: config.corsOrigins,
    pools,
    machineRepository: new MachineRepository(pools.scada),
    areaRepository: new AreaRepository(pools.scada),
    machineTypeRepository: new MachineTypeRepository(pools.scada),
    scadaRepository: new ScadaRepository(pools.scada),
    productionAnalyticsRepository: new ProductionAnalyticsRepository(pools.scada),
});
const shutdown = async (signal) => {
    app.log.info({ signal }, '正在关闭服务');
    await app.close();
    await closeDatabasePools(pools);
    process.exit(0);
};
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
try {
    await app.listen({ host: config.HOST, port: config.PORT });
}
catch (error) {
    app.log.error(error);
    await closeDatabasePools(pools);
    process.exit(1);
}
//# sourceMappingURL=server.js.map