import { type FastifyInstance } from 'fastify';
import type { DatabasePools } from './database.js';
import type { MachineRepositoryContract } from './repositories/machine-repository.js';
import type { MachineTypeRepositoryContract } from './repositories/machine-type-repository.js';
import type { ScadaRepositoryContract } from './repositories/scada-repository.js';
export interface BuildAppOptions {
    corsOrigins: string[];
    pools: DatabasePools;
    machineRepository: MachineRepositoryContract;
    machineTypeRepository?: MachineTypeRepositoryContract;
    scadaRepository: ScadaRepositoryContract;
    logger?: boolean;
}
export declare const buildApp: (options: BuildAppOptions) => Promise<FastifyInstance>;
