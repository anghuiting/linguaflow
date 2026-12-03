import { afterEach, describe, expect, it, vi } from 'vitest'
import { aiCheck, aiDownNote, askAiText, checkBody, enoughWords, LtError, ltCheck, ltFixes, parseVerdict, sameSentence } from './check'
import { GeminiError } from './gemini'
import type { Question } from './levels'

const past: Question = { en: 'What did you eat last night?', zh: '你昨晚吃了什么？', pattern: 'past', answers: ['I had pasta.', 'I ate some noodles.'] }

describe('sameSentence', () => {
  it('大小写、标点、缩写、弯引号、多的空白都不管', () => {
    expect(sameSentence('i am tired', "I'm tired.")).toBe(true)
    expect(sameSentence('I don’t know', 'I do not know')).toBe(true)
    expect(sameSentence("  It's  been a long day!", 'it has been a long day')).toBe(true)
    expect(sameSentence('I cannot go', "I can't go")).toBe(true)
    expect(sameSentence("We won't", 'we will not')).toBe(true)
  })
  it('文法不一样就不算', () => {
    expect(sameSentence('He go there', 'He goes there')).toBe(false)
    expect(sameSentence('I went', 'I have went')).toBe(false)
  })
})

describe('enoughWords', () => {
  it('至少 3 个英文字、没有中文', () => {
    expect(enoughWords('No.')).toBe(false)
    expect(enoughWords('Hotel')).toBe(false)
    expect(enoughWords('I want 去机场 now')).toBe(false)
    expect(enoughWords('Yes I do')).toBe(true)
  })
})

describe('checkBody', () => {
  it('提示词有题目、要练的句型、她的回答；回 JSON', () => {
    const b = checkBody(past, 'I eat pizza.') as any
    const text = b.contents[0].parts[0].text as string
    expect(text).toContain('Question: What did you eat last night?')
    expect(text).toContain('She should answer in the past tense.')
    expect(text).toContain('Her answer: I eat pizza.')
    expect(b.generationConfig.responseMimeType).toBe('application/json')
    expect(b.generationConfig.responseSchema.required).toEqual(['answered', 'how', 'errors', 'corrected', 'natural'])
  })
  it('if 题、不限的题', () => {
    expect((checkBody({ ...past, pattern: 'if' }, 'x') as any).contents[0].parts[0].text).toContain('She should answer with a conditional (if ... would ...).')
    expect((checkBody({ ...past, pattern: 'any' }, 'x') as any).contents[0].parts[0].text).toContain('Any tense is fine.')
  })
})

describe('parseVerdict', () => {
  const full = {
    answered: true,
    how: '',
    errors: [{ wrong: 'eat', right: 'ate', why: '昨晚的事要用过去式', cat: 'tense' }],
    corrected: 'I ate pizza.',
    natural: 'I had pizza.',
  }
  it('完整的原样回来', () => {
    expect(parseVerdict(JSON.stringify(full), 'I eat pizza.')).toEqual(full)
  })
  it('类别不认得 → other；right 空的那笔丢掉', () => {
    const v = parseVerdict(JSON.stringify({ ...full, errors: [{ wrong: 'a', right: 'b', why: 'x', cat: 'grammar' }, { wrong: 'c', right: '', why: 'y', cat: 'word' }] }), 'x')!
    expect(v.errors).toEqual([{ wrong: 'a', right: 'b', why: 'x', cat: 'other' }])
  })
  it('natural 跟正确的句子一样（只差大小写、句点）→ 不放', () => {
    expect(parseVerdict(JSON.stringify({ ...full, natural: 'i ate pizza' }), 'x')!.natural).toBeUndefined()
    expect(parseVerdict(JSON.stringify({ ...full, natural: '' }), 'x')!.natural).toBeUndefined()
  })
  it('corrected 空的 → 她的回答；没有 answered → 当作有回答', () => {
    const v = parseVerdict(JSON.stringify({ errors: [], corrected: '' }), 'I eat pizza.')!
    expect(v.corrected).toBe('I eat pizza.')
    expect(v.answered).toBe(true)
    expect(v.how).toBe('')
  })
  it('看不懂 → null', () => {
    expect(parseVerdict('oops', 'x')).toBeNull()
    expect(parseVerdict('[1]', 'x')).toBeNull()
  })
})

describe('aiCheck', () => {
  afterEach(() => vi.unstubAllGlobals())
  const models = { models: ['gemini-3.8-flash', 'gemini-3.5-flash-lite'].map((n) => ({ name: `models/${n}`, supportedGenerationMethods: ['generateContent'] })) }
  function answer(candidate: object, asked: string[] = []) {
    vi.stubGlobal('fetch', async (url: string) => {
      if (url.includes('/models?')) return Response.json(models)
      asked.push(url.match(/models\/([^:]+):/)![1])
      return Response.json({ candidates: [candidate] })
    })
  }
  it('先用 Flash，回来的结果解析好', async () => {
    const asked: string[] = []
    answer({ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify({ answered: true, how: '', errors: [], corrected: 'I ate pizza.', natural: '' }) }] } }, asked)
    expect(await aiCheck('test-key-check', past, 'I ate pizza.')).toEqual({ answered: true, how: '', errors: [], corrected: 'I ate pizza.' })
    expect(asked).toEqual(['gemini-3.8-flash'])
  })
  it('被挡下 → GeminiError 500', async () => {
    answer({ finishReason: 'SAFETY' })
    const e = await aiCheck('test-key-blocked-check', past, 'x').catch((x) => x)
    expect(e).toBeInstanceOf(GeminiError)
    expect(e.status).toBe(500)
  })
})

describe('aiDownNote', () => {
  it('说为什么，然后说剩下的题怎么做', () => {
    expect(aiDownNote(new GeminiError('今天的免费额度用完了，明天再试', 429))).toBe('AI 检查暂时不能用（今天的免费额度用完了），这一关剩下的题改用语法检查和参考答案')
    expect(aiDownNote(new GeminiError('请求太多，等一分钟再试', 429))).toContain('（请求太多）')
    expect(aiDownNote(new GeminiError('x', 0))).toContain('（没网）')
    expect(aiDownNote(new GeminiError('钥匙好像不对，去 Me 重新贴一次', 400))).toContain('（钥匙好像不对）')
    expect(aiDownNote(new Error('x'))).toContain('（Google 那边出了问题）')
  })
})

describe('ltFixes', () => {
  // 2026-12-03 LanguageTool 对 "i dont like it. he go to the airport" 回的（节录）
  const text = 'i dont like it. he go to the airport'
  const m = (offset: number, length: number, value: string, rule: string, category: string, message = 'msg') => ({ offset, length, message, replacements: [{ value }], rule: { id: rule, category: { id: category } } })
  it('只留文法、拼字、用错字；撇号、大小写不算', () => {
    const matches = [
      m(0, 1, 'I', 'UPPERCASE_SENTENCE_START', 'CASING'),
      m(0, 1, 'I', 'I_LOWERCASE', 'TYPOS'),
      m(2, 4, "don't", 'EN_CONTRACTION_SPELLING', 'TYPOS'),
      m(16, 2, 'He', 'UPPERCASE_SENTENCE_START', 'CASING'),
      m(19, 2, 'goes', 'HE_VERB_AGR', 'GRAMMAR', 'The pronoun ‘he’ is usually used with a third-person verb.'),
    ]
    expect(ltFixes(text, matches)).toEqual([{ wrong: 'go', right: 'goes', why: 'The pronoun ‘he’ is usually used with a third-person verb.', cat: 'other' }])
  })
  it('拼字错 → 用词；没有建议的丢掉', () => {
    expect(ltFixes('I like the hotle', [m(11, 5, 'hotel', 'MORFOLOGIK_RULE_EN_US', 'TYPOS')])).toEqual([{ wrong: 'hotle', right: 'hotel', why: 'msg', cat: 'word' }])
    expect(ltFixes('I like the hotle', [{ ...m(11, 5, '', 'MORFOLOGIK_RULE_EN_US', 'TYPOS'), replacements: [] }])).toEqual([])
  })
})

describe('ltCheck', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('POST 表单，网址里没有她的字', async () => {
    const calls: { url: string; init?: RequestInit }[] = []
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      calls.push({ url, init })
      return Response.json({ matches: [] })
    })
    expect(await ltCheck('He go home')).toEqual([])
    expect(calls[0].url).toBe('https://api.languagetool.org/v2/check')
    expect(calls[0].init?.method).toBe('POST')
    expect(String(calls[0].init?.body)).toContain('text=He+go+home')
    expect(String(calls[0].init?.body)).toContain('language=en-US')
  })
  it('429 → busy；连不上、500 → down', async () => {
    vi.stubGlobal('fetch', async () => new Response('', { status: 429 }))
    expect((await ltCheck('x').catch((e) => e)).kind).toBe('busy')
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('Failed to fetch')
    })
    const e = await ltCheck('x').catch((x) => x)
    expect(e).toBeInstanceOf(LtError)
    expect(e.kind).toBe('down')
    vi.stubGlobal('fetch', async () => new Response('', { status: 500 }))
    expect((await ltCheck('x').catch((e) => e)).kind).toBe('down')
  })
})

describe('askAiText', () => {
  it('题目和她的回答都在里面', () => {
    const t = askAiText(past, 'I eat pizza.')
    expect(t).toContain('外教问：What did you eat last night?')
    expect(t).toContain('我的回答：I eat pizza.')
  })
})
