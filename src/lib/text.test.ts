import { describe, expect, it } from 'vitest'
import { estimateLevel, phraseCandidates, readingMinutes, sentenceAt, tokenize } from './text'

describe('tokenize', () => {
  it('标点、缩写、撇号、连字号都分对，接起来等于原文', () => {
    const s = '"Hello, U.S. friends!" It’s well-known.'
    const t = tokenize(s)
    expect(t.filter((x) => x.word).map((x) => x.t)).toEqual(['Hello', 'U.S.', 'friends', 'It’s', 'well-known'])
    expect(t.map((x) => x.t).join('')).toBe(s)
  })
  it('数字、网址不能点', () => {
    const s = 'In 2026, see https://x.com now'
    expect(tokenize(s).filter((x) => x.word).map((x) => x.t)).toEqual(['In', 'see', 'now'])
    expect(tokenize(s).map((x) => x.t).join('')).toBe(s)
  })
  it("don't 是一个字", () => {
    expect(tokenize("I don't know").filter((x) => x.word).map((x) => x.t)).toEqual(['I', "don't", 'know'])
  })
})

describe('sentenceAt', () => {
  it('回传那个位置所在的那一句', () => {
    const p = 'I left. Then she arrived late! OK?'
    expect(sentenceAt(p, 'I left. Then she '.length)).toBe('Then she arrived late!')
    expect(sentenceAt(p, 0)).toBe('I left.')
  })
})

describe('phraseCandidates', () => {
  it('往后两个、往后三个、往前一个，小写', () => {
    expect(phraseCandidates(['I', 'figure', 'out', 'what'], 1)).toEqual(['figure out', 'figure out what', 'i figure'])
  })
  it('超出范围的不放', () => {
    expect(phraseCandidates(['give', 'up'], 1)).toEqual(['give up'])
    expect(phraseCandidates(['hello'], 0)).toEqual([])
  })
})

describe('readingMinutes', () => {
  it('每分钟 120 字，至少 1 分钟', () => {
    expect(readingMinutes(0)).toBe(1)
    expect(readingMinutes(600)).toBe(5)
    expect(readingMinutes(610)).toBe(6)
  })
})

describe('estimateLevel', () => {
  const easy = ['the', 'man', 'went', 'to', 'a', 'shop', 'and', 'got', 'some', 'milk']
  const rank = (w: string) => ({ ubiquitous: 9000, ephemeral: 12000, salient: 8000 })[w] ?? (easy.includes(w) ? 100 : undefined)
  it('难字比例 < 8% 是 B1，< 15% 是 B2，其他 C1', () => {
    expect(estimateLevel(easy, rank)).toBe('B1')
    expect(estimateLevel([...easy.slice(0, 9), 'ubiquitous'], rank)).toBe('B2')
    expect(estimateLevel([...easy.slice(0, 7), 'ubiquitous', 'ephemeral', 'salient'], rank)).toBe('C1')
  })
  it('大写开头的（人名、地名）不算', () => {
    expect(estimateLevel([...easy, 'Zelenskyy', 'Kyiv', 'Brussels'], rank)).toBe('B1')
  })
})
