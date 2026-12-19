export declare const qrOperators: readonly ['LENGTH_EQUALS', 'LENGTH_RANGE', 'BYTE_LENGTH_EQUALS', 'STARTS_WITH', 'ENDS_WITH', 'CONTAINS', 'NOT_CONTAINS', 'SEGMENT_EQUALS', 'SEGMENT_NOT_EQUALS', 'SEGMENT_CONTAINS', 'SEGMENT_IN_LIST', 'SEGMENT_FORMAT', 'SEGMENT_REGEX', 'SEGMENT_CHARSET', 'SEGMENT_NUMERIC_RANGE', 'SEGMENT_DATE', 'SEGMENT_PRODUCT_ATTRIBUTE', 'SEGMENTS_EQUAL', 'LUHN', 'UNIQUE'];
export type QrOperator = typeof qrOperators[number];
export interface QrCondition {
    id: string;
    name: string;
    operator: QrOperator;
    start?: number;
    length?: number;
    otherStart?: number;
    otherLength?: number;
    value?: string;
    min?: number;
    max?: number;
    attributeName?: string;
    ignoreCase?: boolean;
    negate?: boolean;
    errorMessage: string;
}
export interface QrRuleConfig {
    matchMode: 'ALL' | 'ANY';
    trim: boolean;
    conditions: QrCondition[];
}
export interface QrProductContext {
    ProductCode: string;
    ProductName: string;
    ShortName: string | null;
    Specification: string | null;
}
export interface QrConditionResult {
    id: string;
    name: string;
    operator: QrOperator;
    passed: boolean;
    actual: string;
    expected: string;
    message: string;
}
export interface QrValidationResult {
    passed: boolean;
    normalizedCode: string;
    summary: string;
    conditions: QrConditionResult[];
    uniqueScope: 'GLOBAL' | 'PRODUCT' | 'STATION' | null;
}
export declare const parseRuleConfig: (value: unknown) => QrRuleConfig;
export declare const evaluateQrRule: (rawCode: string, product: QrProductContext, config: QrRuleConfig) => QrValidationResult;
