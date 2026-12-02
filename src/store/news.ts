import { doc, onSnapshot } from 'firebase/firestore'
import type { News } from '../types'
import { col, shared, useShared, writeFields } from './core'

// 新闻：scripts/news.mjs 每 6 小时写进 users/{uid}/news（App 只写 readAt、saved）。
// 排程删掉的那天又被这里改到的，会剩一份没有标题的残缺文档：不显示
const src = shared<News[]>((set, err) =>
  onSnapshot(
    col('news'),
    (s) =>
      set(
        s.docs
          .map((d) => ({ ...d.data(), id: d.id }) as News)
          .filter((n) => typeof n.title === 'string' && Array.isArray(n.paragraphs))
          .sort((a, b) => b.published - a.published),
      ),
    err,
  ),
)
export const useNews = () => useShared(src)
const ref = (id: string) => doc(col('news'), id)
export const markRead = (id: string) => writeFields(ref(id), [{ path: ['readAt'], value: Date.now() }])
export const toggleSaved = (n: News) => writeFields(ref(n.id), [{ path: ['saved'], value: !n.saved }])
