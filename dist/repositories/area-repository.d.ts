import type { Pool } from 'mysql2/promise';
export interface Area {
    AreaID: number;
    AreaName: string;
    MapRows: number;
    MapCols: number;
    GapX: number;
    GapY: number;
    EmptyRowHeight: number;
    EmptyColWidth: number;
    OrderBy: number;
    Status: number;
    MachineCount: number;
    CreateUser: string | null;
    CreateTime: string;
    UpdateUser: string | null;
    UpdateTime: string;
}
export interface AreaMutation {
    AreaName: string;
    MapRows: number;
    MapCols: number;
    GapX: number;
    GapY: number;
    EmptyRowHeight: number;
    EmptyColWidth: number;
    OrderBy: number;
    Status: number;
    operator: string;
}
export interface AreaRepositoryContract {
    list(activeOnly: boolean): Promise<Area[]>;
    findById(areaId: number): Promise<Area | null>;
    findByName(areaName: string): Promise<Area | null>;
    create(input: AreaMutation): Promise<Area>;
    update(areaId: number, input: AreaMutation): Promise<Area | null>;
    deactivate(areaId: number, operator: string): Promise<boolean>;
}
export declare class AreaRepository implements AreaRepositoryContract {
    private readonly pool;
    constructor(pool: Pool);
    list(activeOnly: boolean): Promise<Area[]>;
    findById(areaId: number): Promise<Area | null>;
    findByName(areaName: string): Promise<Area | null>;
    create(input: AreaMutation): Promise<Area>;
    update(areaId: number, input: AreaMutation): Promise<Area | null>;
    deactivate(areaId: number, operator: string): Promise<boolean>;
}
