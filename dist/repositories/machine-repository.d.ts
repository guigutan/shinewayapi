import type { Pool } from 'mysql2/promise';
import type { Machine } from '../types.js';
export interface MachineListQuery {
    page: number;
    pageSize: number;
    search?: string | undefined;
    area?: string | undefined;
    status?: number | undefined;
}
export interface MachineMutation {
    MachineNO: string;
    ShortName: string | null;
    FullName: string | null;
    Brand: string | null;
    Model: string | null;
    Detail: string | null;
    Area: string;
    Stype: string;
    OutDate: string | null;
    Status: number;
    MacAddr: string | null;
    IpAddr: string | null;
    PortNum: number | null;
    OrderBy: number;
    trCount: number;
    tdCount: number;
    rowIndex: number;
    colIndex: number;
    tempItem: string | null;
    tempOneToMany: number;
    operator: string;
}
export interface MachineListResult {
    items: Machine[];
    total: number;
}
export interface MachineRepositoryContract {
    list(query: MachineListQuery): Promise<MachineListResult>;
    findById(machineId: number): Promise<Machine | null>;
    create(input: MachineMutation): Promise<Machine>;
    update(machineId: number, input: MachineMutation): Promise<Machine | null>;
    deactivate(machineId: number, operator: string): Promise<boolean>;
}
export declare class MachineRepository implements MachineRepositoryContract {
    private readonly pool;
    constructor(pool: Pool);
    list(query: MachineListQuery): Promise<MachineListResult>;
    findById(machineId: number): Promise<Machine | null>;
    create(input: MachineMutation): Promise<Machine>;
    update(machineId: number, input: MachineMutation): Promise<Machine | null>;
    private assertLayoutPosition;
    deactivate(machineId: number, operator: string): Promise<boolean>;
}
