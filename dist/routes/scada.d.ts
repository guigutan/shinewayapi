import type { FastifyPluginAsync } from 'fastify';
import type { ScadaRepositoryContract } from '../repositories/scada-repository.js';
export interface ScadaRoutesOptions {
    repository: ScadaRepositoryContract;
}
export declare const scadaRoutes: FastifyPluginAsync<ScadaRoutesOptions>;
