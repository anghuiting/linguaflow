import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, withDefaults } from './settings'

describe('withDefaults', () => {
  it('没有资料时用预设值', () => {
    expect(withDefaults(undefined)).toEqual(DEFAULT_SETTINGS)
    expect(DEFAULT_SETTINGS).toEqual({ dailyGoal: 20, newPerDay: 10, accent: 'us', books: ['expressions', 'ielts'], aiSubs: true })
  })
  it('不在允许值里的每日目标换回预设', () => {
    expect(withDefaults({ dailyGoal: 25 }).dailyGoal).toBe(20)
    expect(withDefaults({ dailyGoal: 45 }).dailyGoal).toBe(45)
  })
  it('每日新词数限制在 0～50 的整数', () => {
    expect(withDefaults({ newPerDay: 999 }).newPerDay).toBe(50)
    expect(withDefaults({ newPerDay: -3 }).newPerDay).toBe(0)
    expect(withDefaults({ newPerDay: 7.6 }).newPerDay).toBe(8)
    expect(withDefaults({ newPerDay: 'x' }).newPerDay).toBe(10)
  })
  it('拿掉不认识的词书', () => {
    expect(withDefaults({ books: ['ielts', 'nope'] }).books).toEqual(['ielts'])
    expect(withDefaults({ books: 'ielts' }).books).toEqual(['expressions', 'ielts'])
  })
  it('口音只收 us / uk', () => {
    expect(withDefaults({ accent: 'uk' }).accent).toBe('uk')
    expect(withDefaults({ accent: 'au' }).accent).toBe('us')
  })
})

describe('称呼', () => {
  it('有写就用，空白或不是字串就没有', () => {
    expect(withDefaults({ name: ' Eleanor ' }).name).toBe('Eleanor')
    expect(withDefaults({ name: '  ' }).name).toBeUndefined()
    expect(withDefaults({ name: 3 }).name).toBeUndefined()
  })
})

describe('AI 字幕设定', () => {
  it('AI 字幕预设开着，只有明确写 false 才关', () => {
    expect(withDefaults({}).aiSubs).toBe(true)
    expect(withDefaults({ aiSubs: false }).aiSubs).toBe(false)
    expect(withDefaults({ aiSubs: 'no' }).aiSubs).toBe(true)
  })
})
