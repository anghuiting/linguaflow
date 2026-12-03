import { describe, expect, it } from 'vitest'
import { dateKey, expressionOfDay, flushOnLeave, streak, studied, tick, type DayLog } from './days'

const log = (p: Partial<DayLog>): DayLog => ({ minutes: 0, reviews: 0, learned: 0, ...p })

describe('dateKey', () => {
  it('用本地日期，午夜前后是不同的两天', () => {
    expect(dateKey(new Date(2026, 11, 2, 23, 59).getTime())).toBe('2026-12-02')
    expect(dateKey(new Date(2026, 11, 3, 0, 1).getTime())).toBe('2026-12-03')
  })
})

describe('studied', () => {
  it('读完一篇新闻也算有学；旧资料没有 reads 也照常', () => {
    expect(studied({ minutes: 0, reviews: 0, learned: 0, reads: 1 })).toBe(true)
    expect(studied({ minutes: 0, reviews: 0, learned: 0, reads: 0, watch: 2 })).toBe(true)
    expect(studied({ minutes: 0, reviews: 0, learned: 0 } as DayLog)).toBe(false)
  })
  it('口语过了一关也算有学', () => {
    expect(studied({ minutes: 0, reviews: 0, learned: 0, levels: 1 })).toBe(true)
  })
  it('有复习、有学新词、或学了 1 分钟以上算有学', () => {
    expect(studied(log({ reviews: 1 }))).toBe(true)
    expect(studied(log({ minutes: 1 }))).toBe(true)
    expect(studied(log({}))).toBe(false)
    expect(studied(undefined)).toBe(false)
  })
})

describe('streak', () => {
  const r = log({ reviews: 3 })
  it('今天有学：从今天往回数', () => {
    expect(streak({ '2026-12-02': r, '2026-12-01': r, '2026-11-30': r, '2026-11-28': r }, '2026-12-02')).toBe(3)
  })
  it('今天还没学：从昨天开始数（不会一早就变 0）', () => {
    expect(streak({ '2026-12-01': r, '2026-11-30': r }, '2026-12-02')).toBe(2)
  })
  it('昨天也没学：0', () => {
    expect(streak({ '2026-11-30': r }, '2026-12-02')).toBe(0)
  })
  it('跨月连着算', () => {
    expect(streak({ '2026-12-01': r, '2026-11-30': r, '2026-11-29': r }, '2026-12-01')).toBe(3)
  })
})

describe('tick', () => {
  it('画面开着、1 分钟内有动作才算时间，满 60 秒变 1 分钟', () => {
    expect(tick(50, 15, true, 5)).toEqual({ carrySec: 5, flushMinutes: 1 })
    expect(tick(0, 15, true, 5)).toEqual({ carrySec: 15, flushMinutes: 0 })
  })
  it('画面在背景、或超过 1 分钟没动作都不算', () => {
    expect(tick(10, 15, false, 0)).toEqual({ carrySec: 10, flushMinutes: 0 })
    expect(tick(10, 15, true, 61)).toEqual({ carrySec: 10, flushMinutes: 0 })
  })
})

describe('expressionOfDay', () => {
  it('同一天总是同一个，清单空时回空字串', () => {
    const list = ['YOLO', 'my bad', 'no cap', 'FOMO']
    expect(expressionOfDay(list, '2026-12-02')).toBe(expressionOfDay(list, '2026-12-02'))
    expect(list).toContain(expressionOfDay(list, '2026-12-02'))
    expect(expressionOfDay([], '2026-12-02')).toBe('')
  })
})

describe('flushOnLeave', () => {
  it('离开画面时剩下的秒数四舍五入：30 秒以上算 1 分钟', () => {
    expect(flushOnLeave(45)).toBe(1)
    expect(flushOnLeave(30)).toBe(1)
    expect(flushOnLeave(29)).toBe(0)
  })
})
