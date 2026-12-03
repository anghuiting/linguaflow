import { describe, expect, it } from 'vitest'
import type { Fix, Verdict } from './check'
import { firstTry, resultOf, startTalk, talkStep, type Talk, type TalkEvent } from './talk'

const run = (t: Talk, ...events: TalkEvent[]) => events.reduce(talkStep, t)
const ok = (corrected: string, natural?: string): Verdict => ({ answered: true, how: '', errors: [], corrected, ...(natural ? { natural } : {}) })
const tense: Fix = { wrong: 'go', right: 'went', why: '昨天的事用过去式', cat: 'tense' }
const bad = (corrected: string, errors: Fix[] = [tense]): Verdict => ({ answered: true, how: '', errors, corrected })

describe('有 AI', () => {
  it('一次就对：done、第一次就答对', () => {
    const t = run(startTalk('ai'), { type: 'submit', text: 'I took the subway.' })
    expect(t.step).toBe('check')
    const d = talkStep(t, { type: 'verdict', v: ok('I took the subway.', 'I rode the subway.') })
    expect(d.step).toBe('done')
    expect(d.final).toBe('I took the subway.')
    expect(d.natural).toBe('I rode the subway.')
    expect(firstTry(d)).toBe(true)
  })
  it('只打 No. → 不送去检查、要重答；之后答对也不算第一次就答对', () => {
    const t = run(startTalk('ai'), { type: 'submit', text: 'No.' })
    expect(t.step).toBe('answer')
    expect(t.how).toBe('用完整的英文句子回答（至少 3 个英文字）')
    const d = run(t, { type: 'submit', text: 'No, I never missed one.' }, { type: 'verdict', v: ok('No, I never missed one.') })
    expect(d.step).toBe('done')
    expect(d.first).toBe('No.')
    expect(firstTry(d)).toBe(false)
  })
  it('答非所问：照 AI 说的重答，不记错', () => {
    const t = run(startTalk('ai'), { type: 'submit', text: 'I like pizza very much.' }, { type: 'verdict', v: { answered: false, how: '试着用过去式说说发生了什么', errors: [tense], corrected: 'x' } })
    expect(t.step).toBe('answer')
    expect(t.how).toBe('试着用过去式说说发生了什么')
    expect(t.found).toEqual([])
    expect(firstTry(t)).toBe(false)
  })
  it('连三次有错 → 改、改、照着打；照着打对了才过', () => {
    const fixed = "I'm going to the airport."
    let t = run(startTalk('ai'), { type: 'submit', text: 'I go to airport.' }, { type: 'verdict', v: bad(fixed) })
    expect(t.step).toBe('fix')
    expect(t.errors).toEqual([tense])
    t = run(t, { type: 'submit', text: 'I going to airport.' }, { type: 'verdict', v: bad(fixed) })
    expect(t.step).toBe('fix')
    t = run(t, { type: 'submit', text: 'I goes to the airport.' }, { type: 'verdict', v: bad(fixed) })
    expect(t.step).toBe('copy')
    expect(t.corrected).toBe(fixed)
    t = talkStep(t, { type: 'submit', text: 'I go to the airport' })
    expect(t.step).toBe('copy')
    expect(t.note).toBe('还有地方不一样，照着上面的句子打')
    t = talkStep(t, { type: 'submit', text: 'i am going to the airport' })
    expect(t.step).toBe('done')
    expect(t.final).toBe(fixed)
    // 同一个错改了三次都还在：错误本只记一次（第一次抓到的那句）
    expect(t.found.map((f) => f.original)).toEqual(['I go to airport.'])
    expect(t.found[0].corrected).toBe(fixed)
    expect(firstTry(t)).toBe(false)
  })
  it('第一次有错就按「我觉得没错」：放行、算第一次就答对、那几个错改记在有疑问', () => {
    const t = run(startTalk('ai'), { type: 'submit', text: 'I go there yesterday.' }, { type: 'verdict', v: bad('I went there yesterday.') }, { type: 'doubt' })
    expect(t.step).toBe('done')
    expect(t.doubt).toBe(true)
    expect(t.final).toBe('I go there yesterday.')
    expect(t.found).toEqual([])
    expect(t.disputed).toEqual([{ ...tense, original: 'I go there yesterday.', corrected: 'I went there yesterday.' }])
    expect(firstTry(t)).toBe(true)
  })
  it('检查时 AI 出错 → 改用 LanguageTool 检查同一句；也连不上 → 照参考答案打', () => {
    let t = run(startTalk('ai'), { type: 'submit', text: 'I would call a taxi.' }, { type: 'ai-failed', note: 'AI 检查暂时不能用（没网），这一关剩下的题改用语法检查和参考答案' })
    expect(t).toMatchObject({ mode: 'plain', step: 'check', text: 'I would call a taxi.' })
    t = talkStep(t, { type: 'lt-down' })
    expect(t.step).toBe('pick')
    expect(t.note).toBe('连不上语法检查，先照参考答案练')
    t = run(t, { type: 'choose', answer: 'I would call a taxi or use a ride app.' }, { type: 'submit', text: 'I would call a taxi or use a ride app' })
    expect(t.step).toBe('done')
    expect(t.final).toBe('I would call a taxi or use a ride app.')
    expect(firstTry(t)).toBe(true)
  })
})

describe('改的时候', () => {
  it('改写时只打几个字（went）→ 还在改的画面、错误和正确的句子都还在', () => {
    const t = run(startTalk('ai'), { type: 'submit', text: 'I go home yesterday.' }, { type: 'verdict', v: bad('I went home yesterday.') }, { type: 'submit', text: 'went' })
    expect(t.step).toBe('fix')
    expect(t.errors).toEqual([tense])
    expect(t.how).toBe('用完整的英文句子回答（至少 3 个英文字）')
  })
  it('改写时 AI 说没答到这一题 → 还在改的画面', () => {
    const t = run(startTalk('ai'), { type: 'submit', text: 'I go home yesterday.' }, { type: 'verdict', v: bad('I went home yesterday.') }, { type: 'submit', text: 'I like pizza a lot.' }, { type: 'verdict', v: { answered: false, how: '说说昨天的事', errors: [], corrected: 'x' } })
    expect(t.step).toBe('fix')
    expect(t.how).toBe('说说昨天的事')
  })
  it('同一个错改了还在：错误本只记一次', () => {
    const t = run(startTalk('ai'), { type: 'submit', text: 'I go home yesterday.' }, { type: 'verdict', v: bad('I went home yesterday.') }, { type: 'submit', text: 'I go home last night.' }, { type: 'verdict', v: bad('I went home last night.') })
    expect(t.found).toHaveLength(1)
    expect(t.misses).toBe(2)
  })
  it('改过以后按「我觉得没错」：最后那次说的错移去有疑问，已经改好的留在错误本', () => {
    const prep: Fix = { wrong: 'in', right: 'at', why: 'x', cat: 'preposition' }
    const t = run(startTalk('ai'), { type: 'submit', text: 'I go home in night.' }, { type: 'verdict', v: bad('I went home at night.', [tense, prep]) }, { type: 'submit', text: 'I went home in night.' }, { type: 'verdict', v: bad('I went home at night.', [prep]) }, { type: 'doubt' })
    expect(t.found.map((f) => f.wrong)).toEqual(['go'])
    expect(t.disputed!.map((f) => f.wrong)).toEqual(['in'])
  })
  it('上一次的「更地道」不会留到答对的时候', () => {
    const t = run(startTalk('ai'), { type: 'submit', text: 'I go home yesterday.' }, { type: 'verdict', v: { ...bad('I went home yesterday.'), natural: 'I headed home yesterday.' } }, { type: 'submit', text: 'I went home yesterday.' }, { type: 'verdict', v: ok('I went home yesterday.') })
    expect(t.step).toBe('done')
    expect(t.natural).toBeUndefined()
  })
  it('AI 连两次说没答到这一题 → 给参考答案照着打，不会一直卡着', () => {
    const off: Verdict = { answered: false, how: '试着用过去式', errors: [], corrected: 'x' }
    const t = run(startTalk('ai'), { type: 'submit', text: 'I like pizza a lot.' }, { type: 'verdict', v: off }, { type: 'submit', text: 'I like pasta a lot.' }, { type: 'verdict', v: off })
    expect(t.step).toBe('pick')
    expect(t.note).toBe('还是没答到这一题要的，挑一句参考答案照着打')
  })
})

describe('没有 AI', () => {
  it('LanguageTool 没抓到错 → 挑参考答案照着打', () => {
    let t = run(startTalk('plain'), { type: 'submit', text: 'I usually take the subway.' }, { type: 'lt', fixes: [] })
    expect(t.step).toBe('pick')
    t = talkStep(t, { type: 'submit', text: 'something else' })
    expect(t.step).toBe('pick')
    t = run(t, { type: 'choose', answer: "I usually take the subway because it's cheap and fast." }, { type: 'submit', text: 'I usually take the subway because it is cheap and fast.' })
    expect(t.step).toBe('done')
    expect(firstTry(t)).toBe(true)
    expect(resultOf(t, 1)).toMatchObject({ q: 1, first: 'I usually take the subway.', final: "I usually take the subway because it's cheap and fast.", firstTry: true, ai: false, found: [] })
  })
  it('LanguageTool 一直有意见 → 第三次直接到参考答案', () => {
    const lt: Fix = { wrong: 'go', right: 'goes', why: 'msg', cat: 'other' }
    let t = run(startTalk('plain'), { type: 'submit', text: 'He go to work.' }, { type: 'lt', fixes: [lt] })
    expect(t.step).toBe('fix')
    expect(t.found).toEqual([{ ...lt, original: 'He go to work.' }])
    t = run(t, { type: 'submit', text: 'He go to work now.' }, { type: 'lt', fixes: [lt] }, { type: 'submit', text: 'He go to his work.' }, { type: 'lt', fixes: [lt] })
    expect(t.step).toBe('pick')
    expect(t.note).toBe('语法检查还是有意见，照参考答案打一句')
    expect(firstTry(t)).toBe(false)
  })
  it('改过以后 LanguageTool 不再报错：那句记成正确的句子', () => {
    const lt: Fix = { wrong: 'go', right: 'goes', why: 'msg', cat: 'other' }
    const t = run(startTalk('plain'), { type: 'submit', text: 'He go to work.' }, { type: 'lt', fixes: [lt] }, { type: 'submit', text: 'He goes to work.' }, { type: 'lt', fixes: [] })
    expect(t.step).toBe('pick')
    expect(t.corrected).toBe('He goes to work.')
  })
  it('LanguageTool 连两次太忙 → 先照参考答案练', () => {
    const t = run(startTalk('plain'), { type: 'submit', text: 'I usually take the subway.' }, { type: 'lt-busy' }, { type: 'submit', text: 'I usually take the subway.' }, { type: 'lt-busy' })
    expect(t.step).toBe('pick')
    expect(t.note).toBe('语法检查太忙了，先照参考答案练')
  })
  it('LanguageTool 太忙 → 回去、等一下再按', () => {
    const t = run(startTalk('plain'), { type: 'submit', text: 'I usually take the subway.' }, { type: 'lt-busy' })
    expect(t.step).toBe('answer')
    expect(t.note).toBe('稍等一下再检查')
    expect(t.misses).toBe(0)
  })
})
