import { describe, expect, it } from 'vitest'
import type { Srs } from '../types'
import { addDays, grade, isMastered, newSrs, startOfDay } from './srs'

// 本地时间 2026-12-02 15:00
const now = new Date(2026, 11, 2, 15, 0).getTime()
const MIN = 60_000
const local = (d: number, h = 0, m = 0) => new Date(2026, 11, d, h, m).getTime()
const review = (interval: number, ease = 2.5): Srs => ({ state: 'review', due: now, interval, ease, step: 0, reps: 5, lapses: 0 })

describe('startOfDay / addDays', () => {
  it('本地午夜，加天数', () => {
    expect(startOfDay(now)).toBe(local(2))
    expect(addDays(startOfDay(now), 4)).toBe(local(6))
  })
})

describe('新词', () => {
  it('good → 学习中第 2 步，10 分钟后再来；再 good → 毕业，明天到期', () => {
    const a = grade(newSrs(now), 'good', now)
    expect(a).toMatchObject({ state: 'learning', step: 1, due: now + 10 * MIN, reps: 1, last: now })
    const b = grade(a, 'good', now)
    expect(b).toMatchObject({ state: 'review', interval: 1, due: local(3) })
  })
  it('easy → 直接毕业，4 天后', () => {
    expect(grade(newSrs(now), 'easy', now)).toMatchObject({ state: 'review', interval: 4, due: local(6) })
  })
  it('again → 回第 1 步，1 分钟后；hard → 同一步', () => {
    expect(grade(newSrs(now), 'again', now)).toMatchObject({ state: 'learning', step: 0, due: now + MIN })
    const a = grade(newSrs(now), 'good', now)
    expect(grade(a, 'hard', now)).toMatchObject({ state: 'learning', step: 1, due: now + 10 * MIN })
  })
})

describe('复习中的词', () => {
  it('good：间隔 × ease', () => {
    expect(grade(review(10), 'good', now)).toMatchObject({ state: 'review', interval: 25, ease: 2.5, due: addDays(local(2), 25) })
  })
  it('hard：间隔 × 1.2，ease − 0.15', () => {
    const r = grade(review(10), 'hard', now)
    expect(r.interval).toBe(12)
    expect(r.ease).toBeCloseTo(2.35)
  })
  it('easy：间隔 × ease × 1.3，ease + 0.15', () => {
    const r = grade(review(10), 'easy', now)
    expect(r.interval).toBe(33)
    expect(r.ease).toBeCloseTo(2.65)
  })
  it('again：重新学，忘记次数 +1，ease − 0.2，10 分钟后', () => {
    const r = grade(review(10), 'again', now)
    expect(r).toMatchObject({ state: 'relearning', lapses: 1, interval: 1, due: now + 10 * MIN })
    expect(r.ease).toBeCloseTo(2.3)
  })
  it('间隔至少多 1 天', () => {
    expect(grade(review(1, 1.3), 'hard', now).interval).toBe(2)
  })
  it('ease 不会低于 1.3', () => {
    expect(grade(review(10, 1.35), 'again', now).ease).toBe(1.3)
  })
})

describe('重新学', () => {
  it('good → 回到复习，明天到期；again → 再 10 分钟', () => {
    const r = grade(review(10), 'again', now)
    expect(grade(r, 'good', now)).toMatchObject({ state: 'review', interval: 1, due: local(3) })
    expect(grade(r, 'again', now)).toMatchObject({ state: 'relearning', due: now + 10 * MIN })
  })
})

describe('跨午夜', () => {
  it('23:59 毕业的卡明天 00:00 才到期，23:59:30 还不到', () => {
    const late = local(2, 23, 59)
    const a = grade(grade(newSrs(late), 'good', late), 'good', late)
    expect(a.due).toBe(local(3))
    expect(a.due <= late + 30_000).toBe(false)
  })
})

describe('isMastered', () => {
  it('复习间隔 21 天以上算掌握', () => {
    expect(isMastered(review(21))).toBe(true)
    expect(isMastered(review(20))).toBe(false)
    expect(isMastered({ ...review(30), state: 'relearning' })).toBe(false)
  })
})

describe('first（第一次学的时间）', () => {
  it('新词第一次打分时记下，之后不变', () => {
    const a = grade(newSrs(now), 'good', now)
    expect(a.first).toBe(now)
    expect(grade(a, 'good', now + 5 * MIN).first).toBe(now)
  })
})
