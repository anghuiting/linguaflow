import type { BookId, VocabEntry } from '../types'
import { vocabId } from './vocab'

// 今天要复习的：不是新词、已经到期的，先到期的先复习
export const dueCards = (entries: VocabEntry[], now: number) => entries.filter((e) => e.srs.state !== 'new' && e.srs.due <= now).sort((a, b) => a.srs.due - b.srs.due)

// 还没学的新词（随手记、读文章存的，和从词书拿出来的），先存的先学
export const freshEntries = (entries: VocabEntry[]) => entries.filter((e) => e.srs.state === 'new').sort((a, b) => a.createdAt - b.createdAt)

const fromBook = (e: VocabEntry) => e.sources[0]?.type === 'book'

// 今天还能学几个词书的新词：每日新词数减掉今天第一次学的词书词（srs.first 是今天）。
// 随手记、阅读、影片存的词是她自己挑的，不受这个限制
export const bookBudget = (newPerDay: number, entries: VocabEntry[], todayStart: number) =>
  Math.max(0, newPerDay - entries.filter((e) => fromBook(e) && (e.srs.first ?? -1) >= todayStart).length)

// 这一轮要学的新词：她自己存的全部；词书来的（过筛按 Learn 的、之前拿出来还没学的）最多到今天的额度，先存的先学
export function deckFresh(entries: VocabEntry[], budget: number) {
  let n = 0
  return freshEntries(entries).filter((e) => !fromBook(e) || n++ < budget)
}

// 还要从词书拿几个新词：额度减掉已经在等着学的词书新词
export const toIntroduce = (budget: number, entries: VocabEntry[]) => Math.max(0, budget - freshEntries(entries).filter(fromBook).length)

// 从打开的词书里按顺序轮流各拿一个，跳过已经在单词库的和已经认识的
export function nextBookWords(books: { id: BookId; words: string[] }[], active: BookId[], has: Set<string>, known: Set<string>, n: number) {
  const lists = active.map((id) => ({ id, words: books.find((b) => b.id === id)?.words ?? [], i: 0 }))
  const out: { book: BookId; text: string }[] = []
  const taken = new Set<string>()
  while (out.length < n && lists.some((l) => l.i < l.words.length)) {
    for (const l of lists) {
      while (l.i < l.words.length) {
        const text = l.words[l.i++]
        const id = vocabId(text)
        if (has.has(id) || known.has(id) || taken.has(id)) continue
        taken.add(id)
        out.push({ book: l.id, text })
        break
      }
      if (out.length >= n) break
    }
  }
  return out
}
