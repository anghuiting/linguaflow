import { describe, expect, it } from 'vitest'
import { levelById, UNITS } from './levels'
import { buildQuiz, fromLevelWord, isUnlocked, nextLevel, nextQueue, normalizeProgress, recordPlay, starsFor, unitDone, validResume, type Resume, type SpeakProgress } from './speak'

// 固定种子的乱数（每次跑结果都一样）
function seeded(seed: number) {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
}
const L1 = levelById('u1-1')!
const L2 = levelById('u1-2')!
const BOSS = levelById('u1-boss')!
const unitWords = UNITS[0].levels.flatMap((l) => l.words.map((w) => w.text))

describe('buildQuiz', () => {
  it('选择题用这个词的 traps：选项 = 答案 + 3 个容易混的', () => {
    for (const x of buildQuiz(L1, seeded(3))) {
      if (x.kind === 'blank') continue
      const w = L1.words.find((y) => y.text === x.word)!
      const want = x.kind === 'en-zh' ? [w.zh, ...w.traps!.zh] : [w.text, ...w.traps!.en]
      expect(new Set(x.options), x.word).toEqual(new Set(want))
    }
  })
  it('没有 traps 的词照旧从同单元抽 3 个', () => {
    const bare = { ...L1, words: L1.words.map(({ traps: _, ...w }) => w) }
    for (const x of buildQuiz(bare, seeded(4))) {
      if (x.kind === 'blank') continue
      expect(new Set(x.options).size).toBe(4)
      for (const o of x.options) expect(x.kind === 'en-zh' ? UNITS[0].levels.flatMap((l) => l.words.map((w) => w.zh)) : unitWords, o).toContain(o)
    }
  })
  it('第 1 关：6 个新词，英→中、中→英各一半，4 个不重复的选项含答案', () => {
    const q = buildQuiz(L1, seeded(1))
    expect(q).toHaveLength(6)
    expect(q.filter((x) => x.kind === 'en-zh')).toHaveLength(3)
    expect(q.filter((x) => x.kind === 'zh-en')).toHaveLength(3)
    for (const x of q) {
      if (x.kind === 'blank') throw new Error('第 1 关不该有挖空')
      expect(new Set(x.options).size).toBe(4)
      expect(x.options).toContain(x.kind === 'en-zh' ? x.zh : x.word)
    }
    expect(new Set(q.map((x) => x.word))).toEqual(new Set(L1.words.map((w) => w.text)))
  })
  it('第 2 关：7 个新词 + 前一关的 4 个旧词，其中 2 题挖空', () => {
    const q = buildQuiz(L2, seeded(2))
    expect(q).toHaveLength(11)
    const old = q.filter((x) => L1.words.some((w) => w.text === x.word))
    expect(old).toHaveLength(4)
    const blanks = q.filter((x) => x.kind === 'blank')
    expect(blanks).toHaveLength(2)
    for (const b of blanks) {
      if (b.kind !== 'blank') continue
      expect(b.text).toContain('____')
      expect(b.answer.toLowerCase()).toBe(b.word.toLowerCase())
      expect(b.sentence).toBe(L1.words.find((w) => w.text === b.word)!.examples[0].en)
    }
  })
  it('Boss：Unit 1 的 30 个词抽 12 个，5 题挖空', () => {
    const q = buildQuiz(BOSS, seeded(3))
    expect(q).toHaveLength(12)
    expect(q.filter((x) => x.kind === 'blank')).toHaveLength(5)
    for (const x of q) expect(unitWords).toContain(x.word)
    expect(new Set(q.map((x) => x.word)).size).toBe(12)
  })
  it('同一个乱数，结果一样', () => {
    expect(buildQuiz(L2, seeded(7))).toEqual(buildQuiz(L2, seeded(7)))
  })
})

describe('nextQueue', () => {
  it('对了拿掉，错了排到最后', () => {
    expect(nextQueue(['a', 'b', 'c'], true)).toEqual(['b', 'c'])
    expect(nextQueue(['a', 'b', 'c'], false)).toEqual(['b', 'c', 'a'])
  })
})

describe('starsFor', () => {
  it('全对三星、70% 两星、其他一星', () => {
    expect(starsFor(10, 10)).toBe(3)
    expect(starsFor(7, 10)).toBe(2)
    expect(starsFor(6, 10)).toBe(1)
  })
})

describe('进度', () => {
  it('normalizeProgress：坏掉的栏位不要', () => {
    expect(normalizeProgress({ levels: { 'u1-1': { best: 2, plays: 3 }, 'u1-2': { best: 'x' }, 'u1-3': { best: 2, plays: 'y', passedAt: 'z' } } })).toEqual({
      'u1-1': { best: 2, plays: 3 },
      'u1-3': { best: 2, plays: 0 },
    })
    expect(normalizeProgress(undefined)).toEqual({})
    expect(normalizeProgress({ levels: { 'u1-1': { best: 5, plays: 1 } } })).toEqual({})
  })
  it('recordPlay：留最好的星星，第一次两星以上的时间不改', () => {
    const a = recordPlay(undefined, 1, 5)
    expect(a).toEqual({ best: 1, plays: 1 })
    const b = recordPlay(a, 3, 9)
    expect(b).toEqual({ best: 3, plays: 2, passedAt: 9 })
    expect(recordPlay(b, 1, 12)).toEqual({ best: 3, plays: 3, passedAt: 9 })
  })
  it('解锁：两星才开下一关；全过了没有下一关', () => {
    const p: SpeakProgress = {}
    expect(isUnlocked(L1, p)).toBe(true)
    expect(isUnlocked(L2, p)).toBe(false)
    expect(nextLevel(p)!.id).toBe('u1-1')
    expect(isUnlocked(L2, { 'u1-1': { best: 1, plays: 1 } })).toBe(false)
    expect(nextLevel({ 'u1-1': { best: 1, plays: 1 } })!.id).toBe('u1-1')
    expect(isUnlocked(L2, { 'u1-1': { best: 2, plays: 1 } })).toBe(true)
    expect(nextLevel({ 'u1-1': { best: 2, plays: 1 } })!.id).toBe('u1-2')
    const all = Object.fromEntries(['u1-1', 'u1-2', 'u1-3', 'u1-4', 'u1-boss'].map((id) => [id, { best: 2, plays: 1 }]))
    expect(nextLevel(all)).toBeNull()
    expect(unitDone(1, all)).toBe(true)
    expect(unitDone(1, p)).toBe(false)
  })
})

describe('fromLevelWord', () => {
  const w = L1.words[0]
  it('来源是 Speak、那一关、第一句例句', () => {
    const e = fromLevelWord(w, L1, undefined, 100)
    expect(e).toMatchObject({ id: 'boarding%20pass', text: 'boarding pass', kind: 'phrase', zh: ['登机牌'], en: [], createdAt: 100 })
    expect(e.sources).toEqual([{ type: 'speak', at: 100, title: 'Unit 1 · At the Airport', sentence: w.examples[0].en }])
    expect(e.examples[0]).toEqual({ en: w.examples[0].en, zh: w.examples[0].zh, from: 'LinguaFlow' })
    expect(e.ipa).toBeUndefined()
    expect(e.srs.state).toBe('new')
  })
  it('有词典：中文接在后面（不重复、最多两个），音标、英文解释用词典的', () => {
    const e = fromLevelWord(w, L1, { w: 'boarding pass', zh: ['登机牌', '登机证', '护照', '别的'], en: ['a pass for boarding'], tags: [], ipa: 'ˈbɔːrdɪŋ pæs' }, 1)
    expect(e.zh).toEqual(['登机牌', '登机证', '护照'])
    expect(e.en).toEqual(['a pass for boarding'])
    expect(e.ipa).toBe('ˈbɔːrdɪŋ pæs')
  })
  it('单字是 word', () => {
    expect(fromLevelWord(L1.words[4], L1, undefined, 1).kind).toBe('word')
  })
})

describe('validResume', () => {
  const good: Resume = { v: 1, level: 'u1-2', stage: 'talk', queue: buildQuiz(L2, seeded(4)).slice(0, 3), missed: ['front desk'], total: 11, q: 1, mode: 'ai', results: [{ q: 0, first: 'Yes I do.', final: 'Yes I do.', found: [], firstTry: true, ai: true }], at: 1 }
  it('好的原样回来', () => {
    expect(validResume(JSON.parse(JSON.stringify(good)))).toEqual(good)
  })
  it('关卡不存在、题号超过、回答数量不对、有不认得的词、乱七八糟 → null', () => {
    expect(validResume({ ...good, level: 'u9-1' })).toBeNull()
    expect(validResume({ ...good, q: 6, results: [] })).toBeNull()
    expect(validResume({ ...good, results: [] })).toBeNull()
    expect(validResume({ ...good, queue: [{ ...good.queue[0], word: 'xyz' }] })).toBeNull()
    expect(validResume({ ...good, stage: 'boss' })).toBeNull()
    expect(validResume({ ...good, mode: 'x' })).toBeNull()
    expect(validResume('garbage')).toBeNull()
  })
  it('会让画面当掉的：对话阶段题号已经到底、小考阶段没有题、题目缺栏位 → null', () => {
    const all = Array.from({ length: 5 }, (_, q) => ({ ...good.results[0], q }))
    expect(validResume({ ...good, q: 5, results: all })).toBeNull()
    expect(validResume({ ...good, stage: 'quiz', queue: [] })).toBeNull()
    const [choice] = buildQuiz(L1, seeded(5))
    expect(validResume({ ...good, queue: [{ ...choice, options: undefined }] })).toBeNull()
    expect(validResume({ ...good, queue: [{ kind: 'blank', word: 'boarding pass', zh: '登机牌', text: '____' }] })).toBeNull()
    expect(validResume({ ...good, stage: 'quiz', q: 0, results: [] })).not.toBeNull()
    expect(validResume(null)).toBeNull()
  })
})
