import { describe, it, expect } from 'vitest'
import {
  asList,
  packList,
  definitionError,
  fieldError,
  validStamp,
  displayField,
} from '../src/domain/fields'
import { seed } from '../src/domain/seed'
import type { Config, FieldKind } from '../src/domain/types'
const data = seed('2026-12-18')
const field = (kind: FieldKind): Config => ({
  id: 'test',
  category: '字段管理',
  name: '交付物',
  description: '',
  active: true,
  required: true,
  options: ['源文件', '切图'],
  field: { target: '工单', kind },
})
describe('多维表与表单共用字段校验', () => {
  it('多选校验、重复值、成员显示和候选值变更', () => {
    const f = field('多选'),
      raw = packList(['源文件', '源文件', '切图'])
    expect(asList(raw)).toEqual(['源文件', '切图'])
    expect(fieldError(data, f, raw)).toBe('')
    expect(fieldError(data, f, '["切图","切图"]')).toBeTruthy()
    expect(fieldError(data, f, '["草图"]')).toBeTruthy()
    expect(fieldError(data, f, '[]')).toBeTruthy()
    expect(displayField(data, field('人员多选'), packList(['u1', 'u2']))).toBe('林知夏、陈屿')
    expect(definitionError(data, { ...f, options: ['源文件', '源文件 '] })).toContain('不可重复')
  })
  it('日期、半天与时分均校验，倒置和日期溢出不可保存', () => {
    const f = field('日期区间')
    expect(validStamp('2026-02-29')).toBe(false)
    expect(validStamp('2028-02-29 下午', '年-月-日 上午/下午')).toBe(true)
    expect(validStamp('2026-12-18 24:01', '年-月-日 时:分')).toBe(false)
    f.field!.unit = '年-月-日 时:分'
    expect(fieldError(data, f, '2026-12-18 12:40|2026-12-18 12:39')).toBeTruthy()
    expect(fieldError(data, f, '2026-12-18 12:40|2026-12-18 12:41')).toBe('')
  })
  it('数值范围、默认值与必选框', () => {
    const f = field('数字')
    f.field!.minimum = 2
    f.field!.maximum = 4
    expect(fieldError(data, f, '2')).toBe('')
    expect(fieldError(data, f, '5')).toContain('范围')
    expect(fieldError(data, f, '3.5')).toContain('非负整数')
    f.field!.defaultValue = '1'
    expect(definitionError(data, f)).toContain('范围')
    expect(fieldError(data, field('CheckBox'), '0')).toContain('勾选')
  })
})
