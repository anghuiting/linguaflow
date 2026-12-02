import type { Source, VocabEntry, VocabKind } from '../types'
import { normalize, type DictEntry, type Example } from './dict'
import type { Expression } from './expressions'
import { isMastered, newSrs } from './srs'

// 文档 id 就是查词用的写法：同一个词（大小写、弯引号不同）只会有一份
export const vocabId = (text: string) => encodeURIComponent(normalize(text))

// 随手记打的字能不能存：要有英文字母、不能太长
export function validCapture(text: string): 'ok' | 'empty' | 'not-english' | 'too-long' {
  const t = text.trim()
  if (!t) return 'empty'
  if (t.length > 120) return 'too-long'
  if (!/[a-z]/i.test(t) || /[㐀-鿿]/.test(t)) return 'not-english'
  return 'ok'
}

const kindOf = (text: string): VocabKind => (text.includes(' ') ? 'phrase' : 'word')

// 来源一样（同一本书、同一篇文章、同一支影片的同一秒、同一句随手记）就不重复记
export const sourceKey = (s: Source) => [s.type, s.book ?? '', s.url ?? '', s.videoId ?? '', s.sec ?? '', s.sentence ?? '', s.title ?? ''].join('|')

export function fromDict(text: string, d: DictEntry | undefined, source: Source, examples: Example[], now: number): VocabEntry {
  const t = normalize(text)
  const e: VocabEntry = {
    id: vocabId(t),
    text: d?.w ?? t,
    kind: kindOf(t),
    zh: d?.zh ?? [],
    en: d?.en ?? [],
    examples,
    sources: [source],
    srs: newSrs(now),
    createdAt: now,
    updatedAt: now,
  }
  // 音标、词性只有词典里有才放（不编，也不写 undefined：Firestore 不收）
  if (d?.ipa) e.ipa = d.ipa
  if (d?.pos) e.pos = d.pos
  return e
}

export function fromExpression(x: Expression, now: number): VocabEntry {
  return {
    id: vocabId(x.text),
    text: x.text,
    kind: x.kind,
    zh: [x.zh],
    en: [x.en],
    examples: [],
    sources: [{ type: 'book', at: now, book: 'expressions' }],
    register: x.register,
    dialogue: x.dialogue,
    similar: x.similar,
    srs: newSrs(now),
    createdAt: now,
    updatedAt: now,
  }
}

// 又在别的地方遇到：只加来源，复习进度不动
export function mergeSource(e: VocabEntry, s: Source, now: number): VocabEntry {
  if (e.sources.some((x) => sourceKey(x) === sourceKey(s))) return e
  return { ...e, sources: [...e.sources, s], updatedAt: now }
}

export function dashboard(entries: VocabEntry[], known: Set<string>, now: number) {
  let fresh = 0
  let learning = 0
  let due = 0
  let mastered = 0
  for (const e of entries) {
    if (e.srs.state === 'new') fresh++
    else {
      if (e.srs.due <= now) due++
      if (isMastered(e.srs)) mastered++
      else learning++
    }
  }
  return { total: entries.length, fresh, learning, due, mastered, known: known.size }
}
