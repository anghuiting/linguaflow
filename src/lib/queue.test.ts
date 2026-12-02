import { describe, expect, it } from 'vitest'
import type { Srs, VocabEntry } from '../types'
import { bookBudget, deckFresh, dueCards, freshEntries, nextBookWords, toIntroduce } from './queue'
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

describe('bookBudget / deckFresh / toIntroduce', () => {
  const book = (text: string, p: Partial<VocabEntry> & { first?: number } = {}) => {
    const { first, ...rest } = p
    return e(text, first ? { state: 'learning', first } : {}, { sources: [{ type: 'book', at: 0, book: 'ielts' }], ...rest })
  }
  it('每日新词数减掉今天第一次学的词书词（昨天学的、随手记的不算）', () => {
    const list = [book('a', { first: now - 10 }), book('b', { first: now - 20 }), book('c', { first: todayStart - 1 }), e('cap', { state: 'learning', first: now })]
    expect(bookBudget(10, list, todayStart)).toBe(8)
    expect(bookBudget(1, list, todayStart)).toBe(0)
  })
  it('这一轮的新词：随手记的全部，词书的最多到额度（先存的先学）', () => {
    const list = [book('b1', { createdAt: 1 }), e('cap1', {}, { createdAt: 2 }), book('b2', { createdAt: 3 }), book('b3', { createdAt: 4 })]
    expect(deckFresh(list, 2).map((x) => x.text)).toEqual(['b1', 'cap1', 'b2'])
    expect(deckFresh(list, 0).map((x) => x.text)).toEqual(['cap1'])
  })
  it('等着学的词书新词够了就不再从词书拿', () => {
    const waiting = [book('b1'), book('b2'), book('b3')]
    expect(toIntroduce(10, waiting)).toBe(7)
    expect(toIntroduce(2, waiting)).toBe(0)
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
