import type { Level, News } from '../types'
import type { SourceId } from './feeds'

const DAY = 86_400_000
const LEVELS: Level[] = ['B1', 'B2', 'C1']

// 只显示 3 天内的；收藏的多旧都留着
export const visibleNews = (list: News[], now: number) => list.filter((n) => n.saved || n.published >= now - 3 * DAY)

export function filterNews(list: News[], q: { source?: SourceId | 'all'; level?: Level | 'all'; saved?: boolean }) {
  return list.filter((n) => (!q.source || q.source === 'all' || n.source === q.source) && (!q.level || q.level === 'all' || n.level === q.level) && (!q.saved || n.saved))
}

// Home 的「今天比较容易的一篇」：今天（本地日）发布、没读过的，B1 < B2 < C1，同级短的先；今天没有就从 3 天内挑
export function easiestUnread(list: News[], now: number): News | undefined {
  const start = new Date(now).setHours(0, 0, 0, 0)
  const unread = visibleNews(list, now).filter((n) => !n.readAt && !n.partial && n.published >= now - 3 * DAY)
  const pick = (l: News[]) => [...l].sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || a.minutes - b.minutes)[0]
  return pick(unread.filter((n) => n.published >= start)) ?? pick(unread)
}
