import type { SourceType, VocabEntry, VocabKind } from '../types'
import { isMastered } from './srs'
import { vocabId } from './vocab'

export type LibraryStatus = 'all' | 'due' | 'learning' | 'mastered' | 'new'
export type LibraryQuery = { text?: string; kind?: VocabKind | 'all'; source?: SourceType | 'all'; status?: LibraryStatus }

const statusOf = (e: VocabEntry, s: LibraryStatus, now: number) => {
  if (s === 'all') return true
  if (s === 'new') return e.srs.state === 'new'
  if (e.srs.state === 'new') return false
  if (s === 'due') return e.srs.due <= now
  return s === 'mastered' ? isMastered(e.srs) : !isMastered(e.srs)
}

// 单词库的搜索和筛选：英文、中文都能搜；最近改过（复习过、加了来源）的排前面
export function filterEntries(entries: VocabEntry[], q: LibraryQuery, now: number): VocabEntry[] {
  const t = q.text?.trim().toLowerCase() ?? ''
  return entries
    .filter((e) => !t || e.text.toLowerCase().includes(t) || e.zh.some((z) => z.includes(t)))
    .filter((e) => !q.kind || q.kind === 'all' || e.kind === q.kind)
    .filter((e) => !q.source || q.source === 'all' || e.sources.some((s) => s.type === q.source))
    .filter((e) => statusOf(e, q.status ?? 'all', now))
    .sort((a, b) => b.updatedAt - a.updatedAt)
}

// 一本词书的进度：在单词库里（学习中）、已认识、还没碰过
export function bookProgress(words: string[], has: Set<string>, known: Set<string>) {
  let learning = 0
  let k = 0
  for (const w of words) {
    const id = vocabId(w)
    if (known.has(id)) k++
    else if (has.has(id)) learning++
  }
  return { total: words.length, learning, known: k, left: words.length - learning - k }
}
