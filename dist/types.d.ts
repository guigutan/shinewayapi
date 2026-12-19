export interface Machine {
    MachineID: number;
    MachineNO: string;
    MacAddr: string | null;
    ShortName: string | null;
    FullName: string | null;
    Brand: string | null;
    Model: string | null;
    Detail: string | null;
    Area: string;
    Stype: string;
    OutDate: string | null;
    Status: number;
    IpAddr: string | null;
    PortNum: number | null;
    OrderBy: number | null;
    trCount: number | null;
    tdCount: number | null;
    rowIndex: number | null;
    colIndex: number | null;
    tempItem: string | null;
    tempOneToMany: number;
    CreateUser: string | null;
    CreateTime: string;
    UpdateUser: string | null;
    UpdateTime: string;
    GapX?: number | null;
    GapY?: number | null;
    EmptyRowHeight?: number | null;
    EmptyColWidth?: number | null;
    MachineTypeIconUrl?: string | null;
}
export interface MachineType {
    Stype: string;
    DisplayName: string;
    Status: number;
    OrderBy: number;
    MachineCount: number;
    IconMime: string | null;
    IconUpdatedAt: string | null;
    IconUrl: string | null;
    CreateTime: string;
    UpdateTime: string;
}
export type LedStatus = -1 | 0 | 1 | 2 | 3;
export interface MachineStatus {
    ScadaID: number | null;
    ScadaNO: number;
    HourScadaNO: number | null;
    WkcntrNum: number;
    WkcntrCount: number;
    OneToMany: number;
    WkcntrSum: number;
    LedStatus: LedStatus;
    ItemString: string;
    OtherMsg: string | null;
    CreateTime: string;
    MachineID: Machine;
}
export interface HourProduction {
    HourScadaNO: number;
    WkcntrSum: number;
}
