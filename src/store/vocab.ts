import { deleteDoc, doc, onSnapshot, setDoc } from 'firebase/firestore'
import { loadBook } from '../lib/books'
import { lookup, type Example, type Found } from '../lib/dict'
import { DELETE, editFields } from '../lib/sync'
import { nextBookWords } from '../lib/queue'
import { fromDict, fromExpression, mergeSource, vocabId } from '../lib/vocab'
import type { BookId, Source, VocabEntry } from '../types'
import { clean, col, meta, shared, track, useShared, writeFields } from './core'

// 单词库：每个词条一份文档 users/{uid}/vocab/{vocabId}；所有模块都存到这里
const vocabSrc = shared<VocabEntry[]>((set, err) =>
  onSnapshot(col('vocab'), (s) => set(s.docs.map((d) => ({ ...d.data(), id: d.id }) as VocabEntry).sort((a, b) => b.updatedAt - a.updatedAt)), err),
)
export const useVocab = () => useShared(vocabSrc)

// Firestore 不收 undefined（来源里没填的栏位）：先拿掉
const plain = <T,>(x: T): T => JSON.parse(JSON.stringify(x))

// 新的写整份；改的只写改过的栏位
export function saveEntry(e: VocabEntry, prev?: VocabEntry) {
  const ref = doc(col('vocab'), e.id)
  const next = plain(e)
  if (!prev) return track(() => setDoc(ref, editFields(next)))
  const p = editFields(next, plain(prev))
  if (Object.keys(p).length) track(() => setDoc(ref, clean(p), { mergeFields: Object.keys(p) }))
}

// 从任何地方存一个词：已经有了就只加来源（复习进度不动），没有就用词典资料建新的。回传词条 id。
// 画面要等单词库读到了（useVocab() 不是 null）才让按「存」，否则分不出是不是已经有了
export function addFromSource(text: string, source: Source, found?: Found, examples: Example[] = []): string {
  const list = vocabSrc.get()
  if (!list) throw new Error('单词库还没读到')
  const now = Date.now()
  const id = vocabId(found?.entry.w ?? text)
  const existing = list.find((e) => e.id === id)
  if (existing) saveEntry(mergeSource(existing, source, now), existing)
  else saveEntry(fromDict(found?.entry.w ?? text, found?.entry, source, examples, now))
  return id
}

export const removeEntry = (id: string) => track(() => deleteDoc(doc(col('vocab'), id)))

// 已经认识的词（过筛时划掉的）：users/{uid}/meta/known 的 words，key 是 vocabId
const knownSrc = shared<Set<string>>((set, err) => onSnapshot(meta('known'), (s) => set(new Set(Object.keys((s.data()?.words ?? {}) as object))), err))
export const useKnown = () => useShared(knownSrc)
export const markKnown = (ids: string[]) => ids.length && writeFields(meta('known'), ids.map((id) => ({ path: ['words', id], value: true })))
export const unmarkKnown = (id: string) => writeFields(meta('known'), [{ path: ['words', id], value: DELETE }])

// 从打开的词书拿 n 个新词进单词库（轮流、跳过已有和已认识的）；回传建好的词条。
// 要等单词库和「已认识」都读到了才能叫
export async function introduceFromBooks(n: number, active: BookId[]): Promise<VocabEntry[]> {
  const list = vocabSrc.get()
  const known = knownSrc.get()
  if (!list || !known) throw new Error('单词库还没读到')
  if (n <= 0 || !active.length) return []
  const books = await Promise.all(active.map(loadBook))
  const picks = nextBookWords(books, active, new Set(list.map((e) => e.id)), known, n)
  const now = Date.now()
  const made: VocabEntry[] = []
  for (const { book, text } of picks) {
    const b = books.find((x) => x.id === book)!
    const x = b.expressions?.[text]
    let e: VocabEntry
    if (x) e = fromExpression(x, now)
    else {
      const r = await lookup(text)
      e = fromDict(text, r.status === 'found' ? r.entry : undefined, { type: 'book', at: now, book }, b.examples[text] ?? [], now)
    }
    saveEntry(e)
    made.push(e)
  }
  return made
}
