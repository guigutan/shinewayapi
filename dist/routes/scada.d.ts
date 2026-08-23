import type { FastifyPluginAsync } from 'fastify';
import type { ScadaRepositoryContract } from '../repositories/scada-repository.js';
import type { ProductionAnalyticsRepository } from '../repositories/production-analytics.js';
export interface ScadaRoutesOptions {
    repository: ScadaRepositoryContract;
    analyticsRepository?: ProductionAnalyticsRepository;
}
export declare const scadaRoutes: FastifyPluginAsync<ScadaRoutesOptions>;
