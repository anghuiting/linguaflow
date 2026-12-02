import { describe, expect, it } from 'vitest'
import { createShared } from './shared'

function source() {
  const calls = { start: 0, stop: 0 }
  let push: (v: number) => void = () => {}
  const s = createShared<number>((set) => {
    calls.start++
    push = set
    return () => calls.stop++
  })
  return { s, calls, push: (v: number) => push(v) }
}

describe('createShared', () => {
  it('只开一次监听，多个使用者共用同一份资料', () => {
    const { s, calls, push } = source()
    let a = 0
    let b = 0
    s.subscribe(() => a++)
    s.subscribe(() => b++)
    expect(calls.start).toBe(1)
    expect(s.get()).toBeNull()
    push(7)
    expect(s.get()).toBe(7)
    expect([a, b]).toEqual([1, 1])
  })

  it('使用者都离开后还保持监听，再回来马上有资料', () => {
    const { s, calls, push } = source()
    const off = s.subscribe(() => {})
    push(3)
    off()
    expect(calls.stop).toBe(0)
    s.subscribe(() => {})
    expect(calls.start).toBe(1)
    expect(s.get()).toBe(3)
  })

  it('监听出错停掉以后，下次有使用者时重新开始，资料先留着', () => {
    let broken = () => {}
    let starts = 0
    const s = createShared<number>((set, b) => {
      starts++
      broken = b
      set(1)
      return () => {}
    })
    s.subscribe(() => {})
    broken()
    expect(s.get()).toBe(1)
    s.subscribe(() => {})
    expect(starts).toBe(2)
  })

  it('reset 关掉监听、清空资料，下次使用时重新开始', () => {
    const { s, calls, push } = source()
    let seen = 0
    s.subscribe(() => seen++)
    push(1)
    s.reset()
    expect(calls.stop).toBe(1)
    expect(s.get()).toBeNull()
    expect(seen).toBe(2) // 清空也会通知
    s.subscribe(() => {})
    expect(calls.start).toBe(2)
  })
})
