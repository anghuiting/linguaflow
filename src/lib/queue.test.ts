import { describe, expect, it } from 'vitest'
import type { Srs, VocabEntry } from '../types'
import { bookBudget, dueCards, freshEntries, nextBookWords } from './queue'
import { newSrs } from './srs'
import { vocabId } from './vocab'

const now = new Date(2026, 11, 2, 15).getTime()
const todayStart = new Date(2026, 11, 2).getTime()
const e = (text: string, srs: Partial<Srs>, p: Partial<VocabEntry> = {}): VocabEntry => ({
  id: vocabId(text),
  text,
  kind: 'word',
  zh: [],
  en: [],
  examples: [],
  sources: [{ type: 'capture', at: 0 }],
  srs: { ...newSrs(0), ...srs },
  createdAt: 0,
  updatedAt: 0,
  ...p,
})

describe('dueCards', () => {
  it('不是新词、已经到期的，按到期时间排', () => {
    const list = [e('a', { state: 'review', due: now - 5 }), e('b', { state: 'review', due: now + 5 }), e('c', { state: 'learning', due: now - 50 }), e('d', { due: now - 99 })]
    expect(dueCards(list, now).map((x) => x.text)).toEqual(['c', 'a'])
  })
})

describe('freshEntries', () => {
  it('新词按加入时间排', () => {
    expect(freshEntries([e('a', {}, { createdAt: 5 }), e('b', { state: 'review' }), e('c', {}, { createdAt: 1 })]).map((x) => x.text)).toEqual(['c', 'a'])
  })
})

describe('bookBudget', () => {
  const fromBook = (n: number, at: number) => Array.from({ length: n }, (_, i) => e(`w${i}`, {}, { createdAt: at, sources: [{ type: 'book', at, book: 'ielts' }] }))
  it('每日新词数减掉今天已经从词书拿的', () => {
    expect(bookBudget(10, fromBook(4, now), todayStart)).toBe(6)
    expect(bookBudget(10, fromBook(12, now), todayStart)).toBe(0)
  })
  it('昨天拿的、随手记存的不算', () => {
    expect(bookBudget(10, [...fromBook(4, todayStart - 1), e('cap', {}, { createdAt: now })], todayStart)).toBe(10)
  })
})

describe('nextBookWords', () => {
  const books = [
    { id: 'expressions' as const, words: ['YOLO', 'my bad', 'no cap'] },
    { id: 'ielts' as const, words: ['issue', 'process', 'effect'] },
  ]
  it('按打开的顺序轮流各拿一个', () => {
    expect(nextBookWords(books, ['expressions', 'ielts'], new Set(), new Set(), 3)).toEqual([
      { book: 'expressions', text: 'YOLO' },
      { book: 'ielts', text: 'issue' },
      { book: 'expressions', text: 'my bad' },
    ])
  })
  it('跳过已经在单词库的和已经认识的', () => {
    const r = nextBookWords(books, ['ielts'], new Set([vocabId('issue')]), new Set([vocabId('process')]), 2)
    expect(r).toEqual([{ book: 'ielts', text: 'effect' }])
  })
  it('没打开的书不拿', () => {
    expect(nextBookWords(books, [], new Set(), new Set(), 3)).toEqual([])
  })
})
