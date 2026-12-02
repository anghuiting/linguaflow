import { describe, expect, it } from 'vitest'
import type { Srs, VocabEntry } from '../types'
import { newSrs } from './srs'
import { blankOut, checkTyped, chooseMode, distractors, gradeFor } from './practice'

const srs = (p: Partial<Srs>): Srs => ({ ...newSrs(0), ...p })
const entry = (text: string, zh: string, p: Partial<VocabEntry> = {}): VocabEntry => ({
  id: text,
  text,
  kind: 'word',
  zh: [zh],
  en: [],
  examples: [],
  sources: [],
  srs: srs({}),
  createdAt: 0,
  updatedAt: 0,
  ...p,
})

describe('chooseMode', () => {
  it('新词先看整张卡', () => {
    expect(chooseMode(entry('a', '甲'), true, true)).toBe('learn')
  })
  it('复习时轮流换题型', () => {
    const at = (reps: number) => entry('a', '甲', { srs: srs({ state: 'review', reps }) })
    expect(chooseMode(at(3), true, true)).toBe('recall')
    expect(chooseMode(at(4), true, true)).toBe('mc-zh-en')
    expect(chooseMode(at(5), true, true)).toBe('blank')
  })
  it('挖空也要有选项，不够就打字', () => {
    expect(chooseMode(entry('a', '甲', { srs: srs({ state: 'review', reps: 5 }) }), false, true)).toBe('type')
  })
  it('没有任何意思的词（没网时存的）只出「自己想」', () => {
    const blank = entry('a', '', { zh: [], en: [], srs: srs({ state: 'review', reps: 4 }) })
    expect(chooseMode(blank, true, true)).toBe('recall')
  })
  it('选项不够或没有例句时改成打字', () => {
    const at = (reps: number) => entry('a', '甲', { srs: srs({ state: 'review', reps }) })
    expect(chooseMode(at(4), false, true)).toBe('type')
    expect(chooseMode(at(5), true, false)).toBe('type')
  })
})

describe('distractors', () => {
  const target = entry('arrive', '到达')
  const pool = [target, entry('reach', '到达'), entry('leave', '离开'), entry('stay', '停留'), entry('go', '去'), entry('YOLO', '人生只有一次', { kind: 'slang' })]
  it('排除自己和意思一样的，同种类的优先', () => {
    const z = distractors(target, pool, 'zh', 3, () => 0)
    expect(z).toHaveLength(3)
    expect(z).not.toContain('到达')
    expect(z).not.toContain('人生只有一次')
  })
  it('英文选项排除答案本身', () => {
    expect(distractors(target, pool, 'text', 3, () => 0)).not.toContain('arrive')
  })
  it('不够时回传比较少的', () => {
    expect(distractors(target, [target, entry('leave', '离开')], 'text')).toEqual(['leave'])
  })
})

describe('blankOut', () => {
  it('短语整串挖掉', () => {
    const b = blankOut("I can't figure out what he's saying.", ['figure out'])
    expect(b).toEqual({ text: "I can't ____ what he's saying.", answer: 'figure out' })
  })
  it('句子里是变形时挖变形', () => {
    expect(blankOut('She arrived late.', ['arrive', 'arrived'])).toEqual({ text: 'She ____ late.', answer: 'arrived' })
  })
  it('只挖整个字（arrive 不会挖到 arrivals）', () => {
    expect(blankOut('Arrivals are on the left.', ['arrive'])).toBeNull()
  })
  it('不分大小写', () => {
    expect(blankOut('YOLO! Just go.', ['yolo'])).toEqual({ text: '____! Just go.', answer: 'YOLO' })
  })
})

describe('checkTyped / gradeFor', () => {
  it('大小写、标点不同算对', () => {
    expect(checkTyped('Figure out!', 'figure out')).toBe('right')
  })
  it('长一点的字差一个字母算差一点', () => {
    expect(checkTyped('recieve', 'receive')).toBe('close')
    expect(checkTyped('cat', 'car')).toBe('wrong')
  })
  it('对 → good、差一点 → hard、错 → again', () => {
    expect(gradeFor('right')).toBe('good')
    expect(gradeFor('close')).toBe('hard')
    expect(gradeFor('wrong')).toBe('again')
  })
})
