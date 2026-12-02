import { arrayRemove, arrayUnion, deleteDoc, doc, onSnapshot, setDoc } from 'firebase/firestore'
import { useSyncExternalStore } from 'react'
import { loadBook } from '../lib/books'
import { lookup, type Example, type Found } from '../lib/dict'
import { findExpression, type Expression } from '../lib/expressions'
import { nextBookWords } from '../lib/queue'
import { DELETE, editFields } from '../lib/sync'
import { fromDict, fromExpression, normalizeEntry, sourceKey } from '../lib/vocab'
import type { BookId, Source, VocabEntry } from '../types'
import { clean, col, meta, shared, track, useShared, writeFields } from './core'

// ---------- 读到的资料是不是已经跟服务器对过 ----------
// 有本机缓存时，监听先给缓存里的（可能是几天前的）；从词书拿新词要等服务器的版本到了才做，
// 不然会把另一台设备已经学过的词当成新词再拿一次
let synced = { vocab: false, known: false }
const syncListeners = new Set<() => void>()
const setSynced = (k: keyof typeof synced, v: boolean) => {
  if (synced[k] === v) return
  synced = { ...synced, [k]: v }
  syncListeners.forEach((l) => l())
}
const subscribeSynced = (l: () => void) => {
  syncListeners.add(l)
  return () => {
    syncListeners.delete(l)
  }
}
export const useVocabSynced = () => useSyncExternalStore(subscribeSynced, () => synced.vocab && synced.known)

// 单词库：每个词条一份文档 users/{uid}/vocab/{vocabId}；所有模块都存到这里。
// 残缺的文档（没有 text）不显示，见 lib/vocab 的 normalizeEntry
const vocabSrc = shared<VocabEntry[]>((set, err) =>
  onSnapshot(
    col('vocab'),
    { includeMetadataChanges: true },
    (s) => {
      setSynced('vocab', !s.metadata.fromCache)
      set(
        s.docs
          .map((d) => normalizeEntry(d.data(), d.id))
          .filter((e): e is VocabEntry => !!e)
          .sort((a, b) => b.updatedAt - a.updatedAt),
      )
    },
    err,
  ),
)
export const useVocab = () => useShared(vocabSrc)

// Firestore 不收 undefined（来源里没填的栏位）：先拿掉
const plain = <T,>(x: T): T => JSON.parse(JSON.stringify(x))
const ref = (id: string) => doc(col('vocab'), id)

// 新建：不写 srs（读的时候当作新词），来源用 arrayUnion 加进去。
// 就算这个词在另一台设备已经有了、这台的缓存还没看到，也不会盖掉那边的复习进度和来源
function createEntry(e: VocabEntry) {
  const { id, srs: _, sources, ...rest } = plain(e)
  track(() => setDoc(ref(id), { ...rest, sources: arrayUnion(...sources) }, { merge: true }))
}

// 改：只写改过的栏位（复习打分只写 srs）
export function saveEntry(e: VocabEntry, prev: VocabEntry) {
  const p = editFields(plain(e), plain(prev))
  if (Object.keys(p).length) track(() => setDoc(ref(e.id), clean(p), { mergeFields: Object.keys(p) }))
}

const addSource = (id: string, s: Source) => track(() => setDoc(ref(id), { sources: arrayUnion(plain(s)), updatedAt: Date.now() }, { merge: true }))
export const removeSource = (id: string, s: Source) => track(() => setDoc(ref(id), { sources: arrayRemove(plain(s)) }, { merge: true }))

// 以前没网时存的（没有意思）：查到了就补上
export function fillMeaning(e: VocabEntry, zh: string[], en: string[], ipa?: string) {
  if (e.zh.length || !zh.length) return
  saveEntry({ ...e, zh, en, ...(ipa ? { ipa } : {}), updatedAt: Date.now() }, e)
}

// 所有「存一个词」都走这里：已经有了只加来源（复习进度不动；以前没有意思的顺便补上），没有就新建。
// 回传 created：这次是不是新建的（过筛的 Undo 要知道该删整个词还是只拿掉来源）。
// 要等单词库读到了才能叫（画面在那之前不让按「存」）
export function upsert(e: VocabEntry): { id: string; created: boolean } {
  const list = vocabSrc.get()
  if (!list) throw new Error('单词库还没读到')
  const existing = list.find((x) => x.id === e.id)
  if (!existing) {
    createEntry(e)
    return { id: e.id, created: true }
  }
  for (const s of e.sources) if (!existing.sources.some((x) => sourceKey(x) === sourceKey(s))) addSource(e.id, s)
  if (!existing.zh.length && e.zh.length) fillMeaning(existing, e.zh, e.en, e.ipa)
  return { id: e.id, created: false }
}

// 从任何地方存一个词（查词面板、过筛、Home 的每日一句）。是口语表达书里的就用那一条的内容
export function addFromSource(text: string, source: Source, found?: Found, examples: Example[] = [], expression?: Expression) {
  const now = Date.now()
  const e = expression ? { ...fromExpression(expression, now, found?.entry), sources: [source] } : fromDict(found?.entry.w ?? text, found?.entry, source, examples, now)
  return upsert(e)
}

export const removeEntry = (id: string) => track(() => deleteDoc(ref(id)))

// 已经认识的词（过筛时划掉的）：users/{uid}/meta/known 的 words，key 是 vocabId
const knownSrc = shared<Set<string>>((set, err) =>
  onSnapshot(
    meta('known'),
    { includeMetadataChanges: true },
    (s) => {
      setSynced('known', !s.metadata.fromCache)
      set(new Set(Object.keys((s.data()?.words ?? {}) as object)))
    },
    err,
  ),
)
export const useKnown = () => useShared(knownSrc)
export const markKnown = (ids: string[]) => ids.length && writeFields(meta('known'), ids.map((id) => ({ path: ['words', id], value: true })))
export const unmarkKnown = (id: string) => writeFields(meta('known'), [{ path: ['words', id], value: DELETE }])

// 从打开的词书拿 n 个新词进单词库（轮流、跳过已有和已认识的）；回传建好的词条。
// 词书下载不了、某个词查不到（没网）就少拿几个，不会让复习开不了
export async function introduceFromBooks(n: number, active: BookId[]): Promise<VocabEntry[]> {
  const list = vocabSrc.get()
  const known = knownSrc.get()
  if (!list || !known) throw new Error('单词库还没读到')
  if (n <= 0 || !active.length) return []
  const books = (await Promise.all(active.map((id) => loadBook(id).catch(() => null)))).filter((b) => !!b)
  const picks = nextBookWords(books, active, new Set(list.map((e) => e.id)), known, n)
  const now = Date.now()
  const made = await Promise.all(
    picks.map(async ({ book, text }) => {
      const b = books.find((x) => x.id === book)!
      const r = await lookup(text)
      const x = b.expressions?.[text]
      if (x) return fromExpression(x, now, r.status === 'found' ? r.entry : undefined)
      if (r.status !== 'found') return null
      return fromDict(text, r.entry, { type: 'book', at: now, book }, b.examples[text] ?? [], now)
    }),
  )
  const ok = made.filter((e): e is VocabEntry => !!e)
  for (const e of ok) createEntry(e)
  return ok
}

// 查词面板、随手记用：她打的字是不是口语表达书里的一条
export async function expressionFor(text: string): Promise<Expression | undefined> {
  try {
    const b = await loadBook('expressions')
    return findExpression(Object.values(b.expressions ?? {}), text)
  } catch {
    return undefined
  }
}
