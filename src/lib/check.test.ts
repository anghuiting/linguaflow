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
  it("it's not / it is not、you're not、I'd = I would 或 I had、let's", () => {
    expect(sameSentence('It is not far', "It's not far")).toBe(true)
    expect(sameSentence("You are not late", "You're not late")).toBe(true)
    expect(sameSentence("that isn't what I ordered", "that's not what I ordered")).toBe(true)
    expect(sameSentence('I would go', "I'd go")).toBe(true)
    expect(sameSentence("I'd put a name tag on it", 'I had put a name tag on it')).toBe(true)
    expect(sameSentence("Let's go", 'let us go')).toBe(true)
  })
  it('would 和 had 不一样、is 和 has 不一样（她最弱的时态）', () => {
    expect(sameSentence('I would put a name tag on it', 'I had put a name tag on it')).toBe(false)
    expect(sameSentence('He is gone', 'He has gone')).toBe(false)
  })
  it('文法不一样就不算', () => {
    expect(sameSentence('He go there', 'He goes there')).toBe(false)
    expect(sameSentence('I went', 'I have went')).toBe(false)
  })
  it('用说的：数字（3 = three、25 = twenty-five）、20% = twenty percent、$3 = three dollars、7:00 = seven、OK = okay', () => {
    expect(sameSentence("Just a carry-on I'm only staying for 3 days", "Just a carry-on. I'm only staying for three days.")).toBe(true)
    expect(sameSentence("I'm planning to check out around 10", "I'm planning to check out around ten.")).toBe(true)
    expect(sameSentence('I have 1 bag to check', 'I have one bag to check.')).toBe(true)
    expect(sameSentence('It costs 25 dollars', 'It costs twenty-five dollars.')).toBe(true)
    expect(sameSentence('We left a 20% tip', 'We left a twenty percent tip.')).toBe(true)
    expect(sameSentence('The fare is about $3', 'The fare is about three dollars.')).toBe(true)
    expect(sameSentence('Can I have a wake-up call at 7:00 tomorrow', 'Can I have a wake-up call at seven tomorrow?')).toBe(true)
    expect(sameSentence('OK sounds good', 'Okay, sounds good.')).toBe(true)
  })
  it('数字不一样还是不算；someone、often 里的 one、ten 不动', () => {
    expect(sameSentence('I stayed for 3 days', 'I stayed for four days')).toBe(false)
    expect(sameSentence('I often ask someone', 'I often ask someone.')).toBe(true)
    expect(sameSentence('I often ask some 1', 'I often ask someone')).toBe(false)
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
  it('类别不认得 → other；wrong、right 都空的那笔丢掉', () => {
    const v = parseVerdict(JSON.stringify({ ...full, errors: [{ wrong: 'a', right: 'b', why: 'x', cat: 'grammar' }, { wrong: '', right: '', why: 'y', cat: 'word' }] }), 'x')!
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
  it('AI 说要删掉的字（right 空的）不能丢掉，不然错的句子会被放过', () => {
    const v = parseVerdict(JSON.stringify({ answered: true, how: '', errors: [{ wrong: 'to', right: '', why: 'home 前面不用 to', cat: 'preposition' }], corrected: 'I went home.', natural: '' }), 'I went to home.')!
    expect(v.errors).toEqual([{ wrong: 'to', right: '', why: 'home 前面不用 to', cat: 'preposition' }])
  })
  it('错误全部被丢掉、但正确的句子跟她的不一样 → 留一个整句的错', () => {
    const v = parseVerdict(JSON.stringify({ answered: true, how: '', errors: [{ wrong: '', right: '', why: '', cat: 'word' }], corrected: 'I went home.' }), 'I go home.')!
    expect(v.errors).toEqual([{ wrong: 'I go home.', right: 'I went home.', why: '', cat: 'other' }])
  })
  it('有错、可是 corrected 跟她的一样 → 自己把错改进去', () => {
    const v = parseVerdict(JSON.stringify({ answered: true, how: '', errors: [{ wrong: 'go', right: 'went', why: 'x', cat: 'tense' }, { wrong: 'to ', right: '', why: 'y', cat: 'preposition' }], corrected: '' }), 'Yesterday I go to home.')!
    expect(v.corrected).toBe('Yesterday I went home.')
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
  it('检查叫它少想（thinkingLevel LOW），比较快', () => {
    expect((checkBody(past, 'I ate pizza.') as { generationConfig: { thinkingConfig: unknown } }).generationConfig.thinkingConfig).toEqual({ thinkingLevel: 'LOW' })
  })
  it('模型不认 thinkingLevel（400）：不带它再问一次', async () => {
    const bodies: string[] = []
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (url.includes('/models?')) return Response.json(models)
      bodies.push(String(init?.body))
      if (String(init?.body).includes('thinkingConfig')) return new Response('{"error":{"message":"Unknown name thinkingLevel"}}', { status: 400 })
      return Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify({ answered: true, how: '', errors: [], corrected: 'I ate pizza.', natural: '' }) }] } }] })
    })
    expect((await aiCheck('test-key-nothink', past, 'I ate pizza.')).corrected).toBe('I ate pizza.')
    expect(bodies).toHaveLength(2)
  })
  it('钥匙不对的 400 不重问', async () => {
    let asked = 0
    vi.stubGlobal('fetch', async (url: string) => {
      if (url.includes('/models?')) return Response.json(models)
      asked++
      return new Response('{"error":{"message":"API key not valid. Please pass a valid API key."}}', { status: 400 })
    })
    const e = await aiCheck('test-key-badkey', past, 'x').catch((x) => x)
    expect(e).toBeInstanceOf(GeminiError)
    expect(e.message).toMatch('钥匙')
    expect(asked).toBe(1)
  })
  it('被挡下 → GeminiError 500', async () => {
    answer({ finishReason: 'SAFETY' })
    const e = await aiCheck('test-key-blocked-check', past, 'x').catch((x) => x)
    expect(e).toBeInstanceOf(GeminiError)
    expect(e.status).toBe(500)
  })
})

describe('aiCheck 等太久', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })
  it('25 秒没回就当 AI 出错（不让她看 2 分钟的 Checking…）', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('fetch', (url: string, init?: RequestInit) => {
      if (url.includes('/models?')) return Promise.resolve(Response.json({ models: [{ name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] }] }))
      return new Promise((_, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))))
    })
    const p = aiCheck('test-key-slow', past, 'I ate pizza.').catch((x) => x)
    await vi.advanceTimersByTimeAsync(25_000)
    const e = await p
    expect(e).toBeInstanceOf(GeminiError)
    expect(e.status).toBe(504)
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
  it("只差大小写、撇号的不算（chicago → Chicago、ive → I've、lets → let's）；大写开头的拼字错当成人名地名", () => {
    const t = 'i flew to chicago and ive been there lets go Xiaohui'
    expect(
      ltFixes(t, [
        m(10, 7, 'Chicago', 'MORFOLOGIK_RULE_EN_US', 'TYPOS'),
        m(22, 3, "I've", 'MORFOLOGIK_RULE_EN_US', 'TYPOS'),
        m(37, 4, "let's", 'LETS_LET', 'TYPOS'),
        m(45, 7, 'Xiaomi', 'MORFOLOGIK_RULE_EN_US', 'TYPOS'),
      ]),
    ).toEqual([])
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
