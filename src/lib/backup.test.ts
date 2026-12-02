import { describe, expect, it } from 'vitest'
import { backupName, makeBackup } from './backup'
import { DEFAULT_SETTINGS } from './settings'
import { SCHEMA_VERSION } from './version'

describe('makeBackup', () => {
  it('带上 App 名字、资料版本，四份资料原样放进去', () => {
    const now = new Date(2026, 11, 2, 23, 30).getTime()
    const p = { vocab: [], known: ['case'], settings: DEFAULT_SETTINGS, days: { '2026-12-02': { minutes: 5, reviews: 3, learned: 1 } } }
    expect(makeBackup(p, now)).toEqual({ app: 'linguaflow', schemaVersion: SCHEMA_VERSION, exportedAt: now, ...p })
  })
})

describe('backupName', () => {
  it('用本地日期', () => {
    expect(backupName(new Date(2026, 11, 2, 23, 30).getTime())).toBe('linguaflow-2026-12-02.json')
  })
})
