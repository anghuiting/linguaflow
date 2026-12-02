import { deleteDoc, doc, onSnapshot, setDoc } from 'firebase/firestore'
import type { Found, Example } from '../lib/dict'
import { DELETE, editFields } from '../lib/sync'
import { fromDict, mergeSource, vocabId } from '../lib/vocab'
import type { Source, VocabEntry } from '../types'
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
