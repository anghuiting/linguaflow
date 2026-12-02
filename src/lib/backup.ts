import type { Settings, VocabEntry } from '../types'
import { dateKey, type DayLog } from './days'
import { SCHEMA_VERSION } from './version'

// 导出的备份：一个 JSON 档，带 App 名字和资料版本（以后做「从备份恢复」时用来认出是不是 LinguaFlow 的、是哪一版）
export function makeBackup(p: { vocab: VocabEntry[]; known: string[]; settings: Settings; days: Record<string, DayLog> }, now: number) {
  return { app: 'linguaflow' as const, schemaVersion: SCHEMA_VERSION, exportedAt: now, ...p }
}

export const backupName = (now: number) => `linguaflow-${dateKey(now)}.json`
