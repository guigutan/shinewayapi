import { describe, expect, it } from 'vitest'
import { evaluateQrRule, type QrRuleConfig } from '../src/qr-rules.js'

const product = { ProductCode: 'P-A100', ProductName: '产品 A', ShortName: 'A100', Specification: 'SW-A100' }
const config: QrRuleConfig = { matchMode: 'ALL', trim: true, conditions: [
  { id: 'length', name: '总长度', operator: 'LENGTH_EQUALS', length: 23, errorMessage: '长度错误' },
  { id: 'material', name: '物料', operator: 'SEGMENT_PRODUCT_ATTRIBUTE', start: 4, length: 4, attributeName: 'ProductCodeSuffix4', errorMessage: '物料错误' },
  { id: 'date', name: '日期', operator: 'SEGMENT_DATE', start: 9, length: 8, value: 'yyyyMMdd', errorMessage: '日期错误' },
  { id: 'serial', name: '流水', operator: 'SEGMENT_FORMAT', start: 18, length: 6, value: '999999', errorMessage: '流水错误' },
  { id: 'unique', name: '防重', operator: 'UNIQUE', value: 'GLOBAL', errorMessage: '重复' },
] }

describe('QR rule evaluator', () => {
  it('accepts a code matching length, product, date and format', () => {
    const result = evaluateQrRule('SW-A100-20260825-000001', product, config)
    expect(result.passed).toBe(true)
    expect(result.uniqueScope).toBe('GLOBAL')
    expect(result.conditions).toHaveLength(5)
  })

  it('rejects a code for another product', () => {
    const result = evaluateQrRule('SW-B200-20260825-000001', product, config)
    expect(result.passed).toBe(false)
    expect(result.summary).toBe('物料错误')
  })

  it('rejects impossible calendar dates', () => {
    const result = evaluateQrRule('SW-A100-20260230-000001', product, config)
    expect(result.passed).toBe(false)
    expect(result.summary).toBe('日期错误')
  })

  it('supports list, numeric range, segment relation and Luhn', () => {
    const advanced: QrRuleConfig = { matchMode: 'ALL', trim: true, conditions: [
      { id: 'list', name: '枚举', operator: 'SEGMENT_IN_LIST', start: 1, length: 2, value: '12,34', errorMessage: '枚举错误' },
      { id: 'range', name: '范围', operator: 'SEGMENT_NUMERIC_RANGE', start: 3, length: 2, min: 10, max: 20, errorMessage: '范围错误' },
      { id: 'relation', name: '关系', operator: 'SEGMENTS_EQUAL', start: 1, length: 2, otherStart: 5, otherLength: 2, errorMessage: '关系错误' },
      { id: 'luhn', name: '校验', operator: 'LUHN', start: 7, length: 11, errorMessage: '校验错误' },
    ] }
    expect(evaluateQrRule('12151279927398713', product, advanced).passed).toBe(true)
  })
})
