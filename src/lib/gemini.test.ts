import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { forgetBusy, GeminiError, generate, geminiError, pickModel, rankModels } from './gemini'

const m = (name: string, methods = ['generateContent']) => ({ name: `models/${name}`, supportedGenerationMethods: methods })

describe('pickModel', () => {
  it('选版本号最大的一般 Flash（不要 lite、pro、preview）', () => {
    expect(pickModel([m('gemini-2.5-flash'), m('gemini-3.5-flash'), m('gemini-3.5-flash-lite'), m('gemini-3.5-pro'), m('gemini-4.0-flash-preview'), m('embedding-001', ['embedContent'])])).toBe('gemini-3.5-flash')
  })
  it('不支援 generateContent 的跳过', () => {
    expect(pickModel([m('gemini-3.5-flash', ['countTokens']), m('gemini-2.5-flash')])).toBe('gemini-2.5-flash')
  })
  it('版本号按数字比（3.10 比 3.9 大）', () => {
    expect(pickModel([m('gemini-3.9-flash'), m('gemini-3.10-flash')])).toBe('gemini-3.10-flash')
  })
  it('没有就回 null', () => {
    expect(pickModel([])).toBeNull()
  })
})

describe('geminiError', () => {
  it('额度用完、钥匙不对、没网、其他', () => {
    expect(geminiError(429, 'quota_metric: GenerateRequestsPerDayPerProjectPerModel')).toBe('今天的免费额度用完了，明天再试')
    expect(geminiError(429, 'GenerateRequestsPerMinutePerProjectPerModel')).toBe('请求太多，等一分钟再试')
    expect(geminiError(400, '{"error":{"message":"API key not valid"}}')).toBe('钥匙好像不对，去 Me 重新贴一次')
    expect(geminiError(403, 'API key expired')).toBe('钥匙好像不对，去 Me 重新贴一次')
    expect(geminiError(0, '')).toBe('没网，连网后再翻译')
    expect(geminiError(500, 'oops')).toBe('翻译失败（错误 500）')
  })
})

describe('rankModels', () => {
  const list = ['gemini-3.8-flash', 'gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.1-flash-lite-preview', 'gemini-3.8-flash-tts', 'gemini-flash-lite-latest', 'gemini-pro-latest'].map((n) => m(n))
  it('听写：Lite 先（版本大的先），再 Flash', () => {
    expect(rankModels(list, 'lite')).toEqual(['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.8-flash', 'gemini-3.5-flash'])
  })
  it('翻译：Flash 先，再 Lite', () => {
    expect(rankModels(list, 'flash')).toEqual(['gemini-3.8-flash', 'gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'])
  })
})

describe('generate', () => {
  beforeEach(() => forgetBusy())
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })
  // 照模型名字回不同的 status；记下呼叫过哪些模型
  function stub(byModel: Record<string, number>) {
    const called: string[] = []
    vi.stubGlobal('fetch', async (url: string) => {
      const model = url.match(/models\/([^:]+):/)![1]
      called.push(model)
      const status = byModel[model]
      return new Response(status === 200 ? JSON.stringify({ ok: model }) : 'error body', { status })
    })
    return called
  }
  it('503 换下一个模型', async () => {
    stub({ a: 503, b: 200 })
    expect((await generate('k', ['a', 'b'], {})).model).toBe('b')
  })
  it('404 也换下一个', async () => {
    stub({ a: 404, b: 200 })
    expect((await generate('k', ['a', 'b'], {})).json).toEqual({ ok: 'b' })
  })
  it('429 不换，直接丢错', async () => {
    const called = stub({ a: 429, b: 200 })
    await expect(generate('k', ['a', 'b'], {})).rejects.toBeInstanceOf(GeminiError)
    expect(called).toEqual(['a'])
  })
  it('回过 503 的模型 5 分钟内排到最后（不再先等它说忙）', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    let called = stub({ a: 503, b: 200 })
    await generate('k', ['a', 'b'], {})
    expect(called).toEqual(['a', 'b'])
    called = stub({ a: 503, b: 200 })
    await generate('k', ['a', 'b'], {})
    expect(called).toEqual(['b'])
    vi.setSystemTime(Date.now() + 5 * 60_000 + 1)
    called = stub({ a: 200, b: 200 })
    await generate('k', ['a', 'b'], {})
    expect(called).toEqual(['a'])
  })
  it('都回过 503 也照顺序全部试；404、500 不记', async () => {
    stub({ a: 503, b: 503 })
    await generate('k', ['a', 'b'], {}).catch(() => {})
    let called = stub({ a: 200, b: 200 })
    await generate('k', ['a', 'b'], {})
    expect(called).toEqual(['a'])
    forgetBusy()
    stub({ a: 404, b: 200 })
    await generate('k', ['a', 'b'], {})
    called = stub({ a: 200, b: 200 })
    await generate('k', ['a', 'b'], {})
    expect(called).toEqual(['a'])
  })
  it('全部都 503：说 Google 太忙', async () => {
    stub({ a: 503, b: 503 })
    const e = await generate('k', ['a', 'b'], {}).catch((x) => x)
    expect(e).toBeInstanceOf(GeminiError)
    expect(e.status).toBe(503)
    expect(e.message).toBe('Google 那边现在太忙，等一下再试')
  })
})

describe('geminiError 的其他情况', () => {
  it('503、听写的说法', () => {
    expect(geminiError(503, '')).toBe('Google 那边现在太忙，等一下再试')
    expect(geminiError(0, '', '听写')).toBe('没网，连网后再听写')
    expect(geminiError(500, 'x', '听写')).toBe('听写失败（错误 500）')
  })
})

describe('等太久', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })
  it('2 分钟没回应就放弃（不会一直卡着）', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('fetch', (_url: string, init: RequestInit) => new Promise((_ok, fail) => init.signal?.addEventListener('abort', () => fail(new DOMException('aborted', 'AbortError')))))
    const p = generate('k', ['a'], {}).catch((x) => x)
    await vi.advanceTimersByTimeAsync(120_000)
    const e = await p
    expect(e).toBeInstanceOf(GeminiError)
    expect(e.status).toBe(504)
  })
})

