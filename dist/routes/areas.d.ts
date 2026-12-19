import type { FastifyPluginAsync } from 'fastify';
import type { AreaRepositoryContract } from '../repositories/area-repository.js';
export interface AreaRoutesOptions {
    areaRepository: AreaRepositoryContract;
}
export declare const areaRoutes: FastifyPluginAsync<AreaRoutesOptions>;
