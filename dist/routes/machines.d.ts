import type { FastifyPluginAsync } from 'fastify';
import type { MachineRepositoryContract } from '../repositories/machine-repository.js';
export interface MachineRoutesOptions {
    repository: MachineRepositoryContract;
}
export declare const machineRoutes: FastifyPluginAsync<MachineRoutesOptions>;
