import type { FastifyPluginAsync } from 'fastify';
import type { MachineTypeRepositoryContract } from '../repositories/machine-type-repository.js';
export interface MachineTypeRoutesOptions {
    repository: MachineTypeRepositoryContract;
}
export declare const machineTypeRoutes: FastifyPluginAsync<MachineTypeRoutesOptions>;
