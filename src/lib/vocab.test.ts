import { describe, expect, it } from 'vitest'
import type { Source, VocabEntry } from '../types'
import type { DictEntry } from './dict'
import type { Expression } from './expressions'
import { newSrs } from './srs'
import { dashboard, fromDict, fromExpression, mergeSource, sourceKey, validCapture, vocabId } from './vocab'

const now = new Date(2026, 11, 2, 15, 0).getTime()
const DAY = 86_400_000
const d: DictEntry = { w: 'figure out', zh: ['弄明白'], en: ['come to understand'], tags: [] }
const src: Source = { type: 'capture', at: now - DAY, title: 'Friends' }

describe('vocabId', () => {
  it('弯引号、大小写不同也是同一个词', () => {
    expect(vocabId('At my wit’s end')).toBe(vocabId("at my wit's end"))
  })
  it('不含 /（Firestore 文档 id 不能有）', () => {
    expect(vocabId('a/b')).not.toContain('/')
  })
})

describe('validCapture', () => {
  it('空白不算错，只是不能存', () => {
    expect(validCapture('')).toBe('empty')
    expect(validCapture('   ')).toBe('empty')
  })
  it('中文、只有符号、emoji 都不是英文', () => {
    expect(validCapture('你好')).toBe('not-english')
    expect(validCapture('!!!')).toBe('not-english')
    expect(validCapture('😀')).toBe('not-english')
  })
  it('超过 120 个字太长', () => {
    expect(validCapture('a'.repeat(121))).toBe('too-long')
  })
  it('英文的词、短语、带撇号的句子都可以', () => {
    expect(validCapture('figure out')).toBe('ok')
    expect(validCapture("it's been a day")).toBe('ok')
  })
})

describe('fromDict', () => {
  it('多个字是短语，从新词开始，带一个来源', () => {
    const e = fromDict('Figure Out', d, src, [], now)
    expect(e).toMatchObject({ id: vocabId('figure out'), text: 'figure out', kind: 'phrase', zh: ['弄明白'], sources: [src], createdAt: now, updatedAt: now })
    expect(e.srs.state).toBe('new')
  })
  it('词典里没有：中文意思空、没有音标（不编）', () => {
    const e = fromDict('blorptastic', undefined, src, [], now)
    expect(e.zh).toEqual([])
    expect(e.ipa).toBeUndefined()
    expect(e.kind).toBe('word')
  })
})

describe('mergeSource', () => {
  const learned: VocabEntry = { ...fromDict('figure out', d, src, [], now - 10 * DAY), srs: { ...newSrs(0), state: 'review', interval: 10, due: now + DAY, reps: 6 } }
  it('从别的地方又遇到：来源加一个，复习进度不变', () => {
    const read: Source = { type: 'read', at: now, url: 'https://bbc.co.uk/x', sentence: 'I figured it out.' }
    const m = mergeSource(learned, read, now)
    expect(m.sources).toHaveLength(2)
    expect(m.srs).toEqual(learned.srs)
    expect(m.updatedAt).toBe(now)
  })
  it('同一个来源再加一次不会重复', () => {
    expect(mergeSource(learned, { ...src, at: now }, now).sources).toHaveLength(1)
    expect(sourceKey(src)).toBe(sourceKey({ ...src, at: now }))
  })
})

describe('fromExpression', () => {
  const x: Expression = {
    id: 'yolo',
    text: 'YOLO',
    kind: 'slang',
    zh: '人生只有一次',
    en: 'you only live once',
    register: 'friends',
    dialogue: [{ who: 'A', line: 'Go?' }, { who: 'B', line: 'YOLO!' }],
    similar: ['life is short'],
  }
  it('带过场合、对话、相近说法，种类跟着表达', () => {
    const e = fromExpression(x, now)
    expect(e).toMatchObject({ id: vocabId('YOLO'), text: 'YOLO', kind: 'slang', zh: ['人生只有一次'], en: ['you only live once'], register: 'friends', similar: ['life is short'] })
    expect(e.dialogue).toEqual(x.dialogue)
    expect(e.sources[0]).toMatchObject({ type: 'book', book: 'expressions' })
  })
})

describe('dashboard', () => {
  const mk = (text: string, srs: Partial<VocabEntry['srs']>): VocabEntry => ({ ...fromDict(text, undefined, src, [], now), srs: { ...newSrs(now), ...srs } })
  it('分出新词、学习中、到期、掌握', () => {
    const list = [
      mk('a', {}),
      mk('b', { state: 'learning', due: now - 1 }),
      mk('c', { state: 'review', interval: 3, due: now + DAY }),
      mk('d', { state: 'review', interval: 30, due: now - 1 }),
    ]
    expect(dashboard(list, new Set(['x', 'y']), now)).toEqual({ total: 4, fresh: 1, learning: 2, due: 2, mastered: 1, known: 2 })
  })
})
