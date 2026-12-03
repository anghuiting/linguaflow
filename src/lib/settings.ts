import type { BookId, Settings } from '../types'

export const DEFAULT_SETTINGS: Settings = { dailyGoal: 20, newPerDay: 10, accent: 'us', books: ['expressions', 'ielts'], aiSubs: true }
const GOALS = [15, 20, 30, 45] as const
const BOOKS: BookId[] = ['ielts', 'toefl', 'expressions']

// 设定读回来时：缺的、型别不对的、不在允许值里的栏位换成预设值（旧资料、别的设备写坏的都不会让画面出错）
export function withDefaults(raw: unknown): Settings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const d = DEFAULT_SETTINGS
  const name = typeof r.name === 'string' && r.name.trim() ? r.name.trim() : undefined
  return {
    ...(name ? { name } : {}),
    dailyGoal: GOALS.includes(r.dailyGoal as never) ? (r.dailyGoal as Settings['dailyGoal']) : d.dailyGoal,
    newPerDay: typeof r.newPerDay === 'number' && Number.isFinite(r.newPerDay) ? Math.min(50, Math.max(0, Math.round(r.newPerDay))) : d.newPerDay,
    accent: r.accent === 'uk' || r.accent === 'us' ? r.accent : d.accent,
    books: Array.isArray(r.books) ? (r.books.filter((b) => BOOKS.includes(b)) as BookId[]) : d.books,
    aiSubs: r.aiSubs !== false,
  }
}
