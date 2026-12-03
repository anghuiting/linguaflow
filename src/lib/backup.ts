import type { Settings, VocabEntry } from '../types'
import { dateKey, type DayLog } from './days'
import type { SpeakProgress } from './speak'
import { SCHEMA_VERSION } from './version'

// 导出的备份：一个 JSON 档，带 App 名字和资料版本（以后做「从备份恢复」时用来认出是不是 LinguaFlow 的、是哪一版）
// speak：闯关进度；mistakes、doubts、answers：口语的错误、有疑问的句子、每题的回答（一笔一份文档，原样放进来）
export type Backup = {
  vocab: VocabEntry[]
  known: string[]
  settings: Settings
  days: Record<string, DayLog>
  speak: SpeakProgress
  mistakes: object[]
  doubts: object[]
  answers: object[]
}
export function makeBackup(p: Backup, now: number) {
  return { app: 'linguaflow' as const, schemaVersion: SCHEMA_VERSION, exportedAt: now, ...p }
}

export const backupName = (now: number) => `linguaflow-${dateKey(now)}.json`
