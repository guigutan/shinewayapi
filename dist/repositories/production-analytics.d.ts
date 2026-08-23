import type { Pool, RowDataPacket } from 'mysql2/promise';
export type ProductionDimension = 'product' | 'machine';
export interface ProductionRange {
    start: number;
    end: number;
}
export interface ProductionReportQuery {
    dimension: ProductionDimension;
    area: string;
    today: ProductionRange;
    last: ProductionRange;
    current: ProductionRange;
    hourly: ProductionRange;
}
export interface ProductionMetric {
    standard: number;
    actual: number;
    rate: number | null;
}
export interface ProductionEntityRow {
    id: string;
    code: string;
    name: string;
    today: ProductionMetric;
    last: ProductionMetric;
    current: ProductionMetric;
    hourly: Array<ProductionMetric & {
        hour: string;
    }>;
}
export interface ProductionReport {
    dimension: ProductionDimension;
    area: string;
    rows: ProductionEntityRow[];
    totals: Omit<ProductionEntityRow, 'id' | 'code' | 'name'>;
}
interface ProductRow extends RowDataPacket {
    ProductID: number;
    ProductCode: string;
    ProductName: string;
    ShortName: string | null;
    Specification: string | null;
    CycleSeconds: number;
    Cavities: number;
    Status: number;
}
export declare class ProductionAnalyticsRepository {
    private readonly pool;
    constructor(pool: Pool);
    private load;
    getReport(query: ProductionReportQuery): Promise<ProductionReport>;
    getUnplannedMachinesLastHour(area: string, at: number): Promise<string[]>;
    private buildReport;
    getMachineContext(machineId: number, area: string, ranges: Omit<ProductionReportQuery, 'dimension' | 'area'>): Promise<{
        machine: ProductionEntityRow | null;
        currentProduct: ProductRow | null;
        schedules: {
            constructor: {
                name: 'RowDataPacket';
            };
            ScheduleID: number;
            MachineID: number;
            ProductID: number | null;
            StartTime: string;
            Note: string | null;
            product: ProductRow | null;
        }[];
    }>;
}
export {};
