import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { checkBook, findExpression, type Expression, type ExpressionBook } from './expressions'

const ok: Expression = {
  id: 'yolo',
  text: 'YOLO',
  kind: 'slang',
  zh: '人生只有一次',
  en: 'You only live once',
  register: 'friends',
  dialogue: [
    { who: 'A', line: 'Should I really book a trip to Japan next week?' },
    { who: 'B', line: 'YOLO! Just go.' },
  ],
  similar: ['Life is short'],
}
const book = (items: Expression[]): ExpressionBook => ({ id: 'expressions', name: 'Expressions', items })

describe('checkBook', () => {
  it('没问题时回传空清单', () => {
    expect(checkBook(book([ok]))).toEqual([])
  })
  it('重复的 id、重复的 text 各报一条', () => {
    expect(checkBook(book([ok, { ...ok, text: 'yolo!' }]))).toHaveLength(1)
    expect(checkBook(book([ok, { ...ok, id: 'other' }]))).toHaveLength(1)
  })
  it('kind、register 不在清单里各报一条', () => {
    expect(checkBook(book([{ ...ok, kind: 'meme' as never }]))).toHaveLength(1)
    expect(checkBook(book([{ ...ok, register: 'formal' as never }]))).toHaveLength(1)
  })
  it('对话不是 2～4 行要报', () => {
    expect(checkBook(book([{ ...ok, dialogue: [ok.dialogue[1]] }]))).toHaveLength(1)
  })
  it('对话里没有用到这个表达（match 或 text）要报', () => {
    expect(checkBook(book([{ ...ok, dialogue: [ok.dialogue[0], { who: 'B', line: 'Just go.' }] }]))).toHaveLength(1)
    const withMatch = { ...ok, text: "at one's wit's end", match: "at my wit's end", dialogue: [{ who: 'A' as const, line: "I'm at my wit's end with this printer." }, { who: 'B' as const, line: 'Let me take a look.' }] }
    expect(checkBook(book([withMatch]))).toEqual([])
  })
  it('中文或英文解释空白要报', () => {
    expect(checkBook(book([{ ...ok, zh: ' ' }]))).toHaveLength(1)
    expect(checkBook(book([{ ...ok, en: '' }]))).toHaveLength(1)
  })
})

describe('public/books/expressions.json', () => {
  const file = JSON.parse(readFileSync(join(__dirname, '../../public/books/expressions.json'), 'utf8')) as ExpressionBook
  it('内容都合格', () => {
    expect(checkBook(file)).toEqual([])
  })
  it('至少 150 条，三类都有', () => {
    expect(file.items.length).toBeGreaterThanOrEqual(150)
    for (const k of ['idiom', 'slang', 'phrase']) expect(file.items.filter((x) => x.kind === k).length).toBeGreaterThanOrEqual(30)
  })
  it('她举的例子和常见的都在里面', () => {
    const texts = new Set(file.items.map((x) => x.text))
    for (const t of ['YOLO', "at my wit's end", 'bad hair day', 'under the weather', 'piece of cake', 'hang in there', 'my bad', "I'm down", 'low-key', 'no cap', 'FOMO', "it's been a day"]) expect(texts, t).toContain(t)
  })
})

describe('findExpression', () => {
  const items = [ok, { ...ok, id: 'wit', text: "at my wit's end", kind: 'idiom' as const }]
  it('大小写、标点、有没有撇号都找得到', () => {
    expect(findExpression(items, 'yolo!')?.id).toBe('yolo')
    expect(findExpression(items, 'At my wits end')?.id).toBe('wit')
    expect(findExpression(items, 'at my wit’s end')?.id).toBe('wit')
  })
  it('找不到回 undefined', () => {
    expect(findExpression(items, 'hello')).toBeUndefined()
  })
})
