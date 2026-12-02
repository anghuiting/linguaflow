import { describe, expect, it } from 'vitest'
import type { Srs, VocabEntry } from '../types'
import { bookProgress, filterEntries } from './library'
import { newSrs } from './srs'
import { vocabId } from './vocab'

const now = new Date(2026, 11, 2, 15).getTime()
const e = (text: string, zh: string, p: Omit<Partial<VocabEntry>, 'srs'> & { srs?: Partial<Srs> } = {}): VocabEntry => ({
  id: vocabId(text),
  text,
  kind: 'word',
  zh: [zh],
  en: [],
  examples: [],
  sources: [{ type: 'book', at: 0, book: 'ielts' }],
  createdAt: 0,
  updatedAt: 0,
  ...p,
  srs: { ...newSrs(0), ...p.srs },
})
const list = [
  e('figure out', '弄明白', { kind: 'phrase', updatedAt: 3, sources: [{ type: 'capture', at: 0 }], srs: { state: 'review', interval: 3, due: now - 1 } }),
  e('issue', '问题', { updatedAt: 5, srs: { state: 'review', interval: 30, due: now + 9e9 } }),
  e('YOLO', '人生只有一次', { kind: 'slang', updatedAt: 1 }),
  e('effect', '影响', { updatedAt: 4, srs: { state: 'learning', due: now + 60_000 } }),
]

describe('filterEntries', () => {
  it('中文也能搜，不分大小写', () => {
    expect(filterEntries(list, { text: '弄明白' }, now).map((x) => x.text)).toEqual(['figure out'])
    expect(filterEntries(list, { text: 'yolo' }, now).map((x) => x.text)).toEqual(['YOLO'])
  })
  it('按状态筛', () => {
    expect(filterEntries(list, { status: 'due' }, now).map((x) => x.text)).toEqual(['figure out'])
    expect(filterEntries(list, { status: 'mastered' }, now).map((x) => x.text)).toEqual(['issue'])
    expect(filterEntries(list, { status: 'new' }, now).map((x) => x.text)).toEqual(['YOLO'])
    expect(filterEntries(list, { status: 'learning' }, now).map((x) => x.text)).toEqual(['effect', 'figure out'])
  })
  it('按来源、种类筛', () => {
    expect(filterEntries(list, { source: 'capture' }, now).map((x) => x.text)).toEqual(['figure out'])
    expect(filterEntries(list, { kind: 'slang' }, now).map((x) => x.text)).toEqual(['YOLO'])
  })
  it('不筛时全部，最近改过的在前', () => {
    expect(filterEntries(list, {}, now).map((x) => x.text)).toEqual(['issue', 'effect', 'figure out', 'YOLO'])
  })
})

describe('bookProgress', () => {
  it('学习中 + 已认识 + 还没碰 = 全部', () => {
    const words = ['issue', 'process', 'effect', 'case', 'system']
    const p = bookProgress(words, new Set([vocabId('issue'), vocabId('effect')]), new Set([vocabId('case')]))
    expect(p).toEqual({ total: 5, learning: 2, known: 1, left: 2 })
    expect(p.learning + p.known + p.left).toBe(p.total)
  })
})
