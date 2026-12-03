import { describe, expect, it } from 'vitest'
import type { Video } from '../types'
import { continueVideo } from './videoList'

const DAY = 86_400_000
const now = Date.UTC(2026, 11, 3, 12)
const v = (id: string, p: Partial<Video>): Video => ({ id, title: id, channel: 'c', duration: 600, pos: 100, updatedAt: now, ...p })

describe('continueVideo', () => {
  it('跳过快看完的，挑最近一支还没看完的', () => {
    expect(continueVideo([v('done', { pos: 980, duration: 991 }), v('half', { updatedAt: now - DAY })], now)?.id).toBe('half')
  })
  it('只有 14 天以前的 → 没有', () => {
    expect(continueVideo([v('old', { updatedAt: now - 20 * DAY })], now)).toBeUndefined()
  })
  it('长度还不知道（0）的跳过', () => {
    expect(continueVideo([v('zero', { duration: 0 }), v('ok', {})], now)?.id).toBe('ok')
  })
})
