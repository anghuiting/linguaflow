import { describe, expect, it } from 'vitest'
import { backupName, makeBackup } from './backup'
import { DEFAULT_SETTINGS } from './settings'
import { SCHEMA_VERSION } from './version'

describe('makeBackup', () => {
  it('带上 App 名字、资料版本，单词库、设定、每天的纪录、闯关进度、错误、有疑问的句子、回答原样放进去', () => {
    const now = new Date(2026, 11, 2, 23, 30).getTime()
    const p = {
      vocab: [],
      known: ['case'],
      settings: DEFAULT_SETTINGS,
      days: { '2026-12-02': { minutes: 5, reviews: 3, learned: 1, levels: 1 } },
      speak: { 'u1-1': { best: 2, plays: 1, passedAt: now } },
      mistakes: [{ id: 'm1', original: 'He go home.', wrong: 'go', right: 'goes' }],
      doubts: [{ id: 'd1', answer: 'I very like it.' }],
      answers: [{ id: 'a1', first: 'He go home.', final: 'He goes home.' }],
    }
    expect(makeBackup(p, now)).toEqual({ app: 'linguaflow', schemaVersion: SCHEMA_VERSION, exportedAt: now, ...p })
  })
})

describe('backupName', () => {
  it('用本地日期', () => {
    expect(backupName(new Date(2026, 11, 2, 23, 30).getTime())).toBe('linguaflow-2026-12-02.json')
  })
})
