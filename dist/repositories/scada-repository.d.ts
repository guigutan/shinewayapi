import type { Pool } from 'mysql2/promise';
import type { HourProduction, MachineStatus } from '../types.js';
export interface ScadaRepositoryContract {
    getMachineStatuses(scadaNo: number, area: string): Promise<MachineStatus[]>;
    getTotalProduction(startScadaNo: number, endScadaNo: number, area: string): Promise<number>;
    getHourlyProduction(machineId: number, startScadaNo: number, endScadaNo: number): Promise<HourProduction[]>;
    getProductionTotals?(ranges: ProductionTotalRanges, area: string): Promise<ProductionTotals>;
}
export interface ProductionTotalRanges {
    todayStart: number;
    todayEnd: number;
    lastStart: number;
    lastEnd: number;
    currentStart: number;
    currentEnd: number;
}
export interface ProductionTotals {
    today: number;
    last: number;
    current: number;
}
export declare class ScadaRepository implements ScadaRepositoryContract {
    private readonly pool;
    constructor(pool: Pool);
    getMachineStatuses(scadaNo: number, area: string): Promise<MachineStatus[]>;
    getTotalProduction(startScadaNo: number, endScadaNo: number, area: string): Promise<number>;
    getProductionTotals(ranges: ProductionTotalRanges, area: string): Promise<ProductionTotals>;
    getHourlyProduction(machineId: number, startScadaNo: number, endScadaNo: number): Promise<HourProduction[]>;
}
