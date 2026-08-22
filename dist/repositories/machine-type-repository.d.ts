import type { Pool } from 'mysql2/promise';
import type { MachineType } from '../types.js';
export interface MachineTypeMutation {
    Stype: string;
    DisplayName: string;
    Status: number;
    OrderBy: number;
}
export interface MachineTypeIconMutation {
    mime: string;
    data: Buffer;
}
export interface MachineTypeIcon {
    data: Buffer;
    mime: string;
    updatedAt: string;
}
export interface MachineTypeRepositoryContract {
    list(activeOnly?: boolean): Promise<MachineType[]>;
    create(input: MachineTypeMutation): Promise<MachineType>;
    update(stype: string, input: Omit<MachineTypeMutation, 'Stype'>): Promise<MachineType | null>;
    deactivate(stype: string): Promise<boolean>;
    updateIcon(stype: string, icon: MachineTypeIconMutation): Promise<MachineType | null>;
    getIcon(stype: string): Promise<MachineTypeIcon | null>;
}
export declare class MachineTypeRepository implements MachineTypeRepositoryContract {
    private readonly pool;
    constructor(pool: Pool);
    list(activeOnly?: boolean): Promise<MachineType[]>;
    private find;
    create(input: MachineTypeMutation): Promise<MachineType>;
    update(stype: string, input: Omit<MachineTypeMutation, 'Stype'>): Promise<MachineType | null>;
    deactivate(stype: string): Promise<boolean>;
    updateIcon(stype: string, icon: MachineTypeIconMutation): Promise<MachineType | null>;
    getIcon(stype: string): Promise<MachineTypeIcon | null>;
}
