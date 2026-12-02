import { describe, expect, it } from 'vitest'
import { geminiError, pickModel } from './gemini'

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
