import { describe, expect, it } from 'vitest'
import type { News } from '../types'
import { easiestUnread, filterNews, visibleNews } from './newsList'

const now = new Date(2026, 11, 2, 15).getTime()
const H = 3_600_000
let n = 0
const news = (p: Partial<News>): News => ({ id: `n${n++}`, source: 'bbc', title: 't', summary: '', url: 'u', published: now - H, fetchedAt: now, paragraphs: [], level: 'B2', words: 600, minutes: 5, ...p })

describe('visibleNews', () => {
  it('3 天内的，加上收藏的（多旧都留）', () => {
    const a = news({ published: now - 10 * H })
    const old = news({ published: now - 4 * 24 * H })
    const keep = news({ published: now - 4 * 24 * H, saved: true })
    expect(visibleNews([a, old, keep], now)).toEqual([a, keep])
  })
})

describe('filterNews', () => {
  const list = [news({ source: 'bbc', level: 'B1' }), news({ source: 'cnn', level: 'C1', saved: true }), news({ source: 'npr', level: 'B2' })]
  it('按来源、难度、收藏', () => {
    expect(filterNews(list, { source: 'cnn' })).toEqual([list[1]])
    expect(filterNews(list, { level: 'B1' })).toEqual([list[0]])
    expect(filterNews(list, { saved: true })).toEqual([list[1]])
    expect(filterNews(list, { source: 'all', level: 'all' })).toEqual(list)
  })
})

describe('easiestUnread', () => {
  it('今天的、没读过的：B1 先，同级短的先', () => {
    const b2 = news({ level: 'B2', minutes: 3 })
    const b1long = news({ level: 'B1', minutes: 9 })
    const b1short = news({ level: 'B1', minutes: 4 })
    const read = news({ level: 'B1', minutes: 1, readAt: now })
    expect(easiestUnread([b2, b1long, b1short, read], now)).toBe(b1short)
  })
  it('今天没有就从 3 天内找', () => {
    const y = news({ published: now - 30 * H, level: 'C1' })
    expect(easiestUnread([y, news({ published: now - 5 * 24 * H, level: 'B1' })], now)).toBe(y)
  })
  it('只有摘要的（拿不到全文）不推荐', () => {
    const partial = news({ level: 'B1', minutes: 1, partial: true })
    const full = news({ level: 'C1', minutes: 9 })
    expect(easiestUnread([partial, full], now)).toBe(full)
  })
  it('全部读过回 undefined', () => {
    expect(easiestUnread([news({ readAt: now })], now)).toBeUndefined()
  })
})
