import { describe, expect, it } from 'vitest'
import { levelById, LEVELS, UNITS } from './levels'
import { blankOut } from './practice'

const CJK = /[㐀-鿿]/
const words = (s: string) => s.match(/[a-z]+/gi)?.length ?? 0
const unit1 = UNITS[0].levels
const allWords = unit1.flatMap((l) => l.words)

describe('单元', () => {
  it('4 个单元，Unit 2～4 还没有关卡', () => {
    expect(UNITS.map((u) => u.n)).toEqual([1, 2, 3, 4])
    for (const u of UNITS.slice(1)) {
      expect(u.levels).toEqual([])
      expect(u.title).toBeTruthy()
      expect(u.zh).toMatch(CJK)
    }
  })
  it('Unit 1：新词 6 / 7 / 8 / 9 / 0，共 30；id 不重复；最后是 Boss', () => {
    expect(unit1.map((l) => l.words.length)).toEqual([6, 7, 8, 9, 0])
    expect(allWords).toHaveLength(30)
    expect(new Set(LEVELS.map((l) => l.id)).size).toBe(LEVELS.length)
    expect(levelById('u1-boss')!.boss).toBe(true)
    expect(unit1.map((l) => l.n)).toEqual([1, 2, 3, 4, 5])
  })
})

describe('新词', () => {
  it('英文、中文都不重复（选择题的选项不能一样）', () => {
    expect(new Set(allWords.map((w) => w.text.toLowerCase())).size).toBe(30)
    expect(new Set(allWords.map((w) => w.zh)).size).toBe(30)
  })
  it('例句 1～2 句，第一句含这个词本身（挖空题要用）', () => {
    for (const w of allWords) {
      expect(w.examples.length, w.text).toBeGreaterThanOrEqual(1)
      expect(w.examples.length, w.text).toBeLessThanOrEqual(2)
      for (const x of w.examples) {
        expect(x.en, w.text).toBeTruthy()
        expect(x.zh, w.text).toMatch(CJK)
      }
      expect(blankOut(w.examples[0].en, [w.text]), w.text).not.toBeNull()
    }
  })
  it('每个新词都有 3 个容易混的中文、3 个英文：不重复、不等于答案、中文栏有中文、英文栏没有', () => {
    for (const w of allWords) {
      const t = w.traps!
      expect(t, w.text).toBeTruthy()
      expect(t.zh, w.text).toHaveLength(3)
      expect(t.en, w.text).toHaveLength(3)
      expect(new Set(t.zh).size, w.text).toBe(3)
      expect(new Set(t.en.map((x) => x.toLowerCase())).size, w.text).toBe(3)
      for (const x of t.zh) {
        expect(x, w.text).toMatch(CJK)
        expect(x, w.text).not.toBe(w.zh)
      }
      for (const x of t.en) {
        expect(x, w.text).not.toMatch(CJK)
        expect(x.toLowerCase(), w.text).not.toBe(w.text.toLowerCase())
      }
    }
  })
})

describe('对话题目', () => {
  it('一般关 5 题、Boss 8 题；参考答案 2～3 个，每个至少 3 个英文字', () => {
    for (const l of unit1) {
      expect(l.questions, l.id).toHaveLength(l.boss ? 8 : 5)
      for (const q of l.questions) {
        expect(q.answers.length, q.en).toBeGreaterThanOrEqual(2)
        expect(q.answers.length, q.en).toBeLessThanOrEqual(3)
        for (const a of q.answers) expect(words(a), a).toBeGreaterThanOrEqual(3)
      }
    }
  })
  it('每关至少一题过去式、一题 if；Boss 至少 6 题过去式', () => {
    for (const l of unit1) {
      expect(l.questions.some((q) => q.pattern === 'past'), l.id).toBe(true)
      expect(l.questions.some((q) => q.pattern === 'if'), l.id).toBe(true)
    }
    expect(levelById('u1-boss')!.questions.filter((q) => q.pattern === 'past').length).toBeGreaterThanOrEqual(6)
  })
})

describe('中英文栏位', () => {
  it('英文栏位没有中文字，中文栏位有', () => {
    for (const l of unit1) {
      expect(l.title).not.toMatch(CJK)
      expect(l.zh).toMatch(CJK)
      expect(l.scene).toMatch(CJK)
      for (const w of l.words) {
        expect(w.text).not.toMatch(CJK)
        expect(w.zh).toMatch(CJK)
        for (const x of w.examples) expect(x.en, x.en).not.toMatch(CJK)
      }
      for (const q of l.questions) {
        expect(q.en).not.toMatch(CJK)
        expect(q.zh).toMatch(CJK)
        for (const a of q.answers) expect(a).not.toMatch(CJK)
      }
    }
  })
})
