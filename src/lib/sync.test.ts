import { describe, expect, it } from 'vitest'
import { changes, DELETE, editFields, live, nest } from './sync'

describe('changes', () => {
  it('只留改过的最上层栏位，不管栏位顺序', () => {
    expect(changes({ a: 1, b: { x: 1, y: 2 } }, { b: { y: 2, x: 1 }, a: 2 })).toEqual({ a: 2 })
  })
  it('里面的内容不同也算改过；拿掉的栏位是 undefined；没改返回空', () => {
    expect(changes({ a: [1, 2], b: 1 } as { a: number[]; b?: number }, { a: [1, 3] })).toEqual({ a: [1, 3], b: undefined })
    expect(changes({ a: 1 }, { a: 1 })).toEqual({})
  })
})

describe('live', () => {
  it('跳过有 deletedAt 的，和没有 createdAt 的残缺资料', () => {
    expect(live([{ id: 'a', createdAt: 1 }, { id: 'b', createdAt: 1, deletedAt: 5 }, { id: 'c', note: '只有改的栏位' }])).toEqual([{ id: 'a', createdAt: 1 }])
  })
})

describe('editFields / nest', () => {
  it('没有 prev 是全部栏位，有 prev 只留改过的，都不含 id', () => {
    const item = { id: 'x', name: '新', note: '' }
    expect(editFields(item)).toEqual({ name: '新', note: '' })
    expect(editFields(item, { id: 'x', name: '旧', note: '' })).toEqual({ name: '新' })
    expect(editFields(item, item)).toEqual({})
  })
  it('栏位路径变成嵌套资料，路径清单对得上；DELETE 换成删除', () => {
    const { data, paths } = nest([{ path: ['month'], value: '2026-11' }, { path: ['txs', 't1', 'note'], value: '午餐' }, { path: ['deleted', 't1'], value: DELETE }], 'DEL')
    expect(data).toEqual({ month: '2026-11', txs: { t1: { note: '午餐' } }, deleted: { t1: 'DEL' } })
    expect(paths).toEqual([['month'], ['txs', 't1', 'note'], ['deleted', 't1']])
  })
})
