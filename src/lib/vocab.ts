import type { Source, VocabEntry, VocabKind } from '../types'
import { normalize, type DictEntry, type Example } from './dict'
import type { Expression } from './expressions'
import { isMastered, newSrs } from './srs'

// 文档 id 就是查词用的写法：同一个词（大小写、弯引号不同）只会有一份
export const vocabId = (text: string) => encodeURIComponent(normalize(text))

// 随手记打的字能不能存：要有英文字母、不能太长
// validCapture 不通过时给她看的话
export const CAPTURE_REASON = { 'not-english': '请输入英文', 'too-long': '太长了，最多 120 个字' } as const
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

// 词典也有这个字（bet、extra、chill）：口语的意思在前，词典的意思接在后面（最多两行）
export function fromExpression(x: Expression, now: number, dict?: DictEntry): VocabEntry {
  return {
    id: vocabId(x.text),
    text: x.text,
    kind: x.kind,
    zh: [x.zh, ...(dict?.zh.slice(0, 2) ?? [])],
    en: [x.en],
    ...(dict?.ipa ? { ipa: dict.ipa } : {}),
    ...(x.dated ? { dated: true } : {}),
    ...(x.match ? { match: x.match } : {}),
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

// 从 Firestore 读回来的一份：没有 text 的是残缺的（另一台设备删掉后，这台又改了它的几个栏位），丢掉；
// 新建时不写 srs（免得盖掉另一台设备的进度），读的时候当作新词；缺的清单补空的
const list = <T,>(v: unknown) => (Array.isArray(v) ? (v as T[]) : [])
export function normalizeEntry(raw: Record<string, unknown>, id: string): VocabEntry | null {
  if (typeof raw.text !== 'string' || !raw.text) return null
  const createdAt = typeof raw.createdAt === 'number' ? raw.createdAt : typeof raw.updatedAt === 'number' ? raw.updatedAt : 0
  return {
    ...(raw as Partial<VocabEntry>),
    id,
    text: raw.text,
    kind: (raw.kind as VocabKind) ?? kindOf(raw.text),
    zh: list(raw.zh),
    en: list(raw.en),
    examples: list(raw.examples),
    sources: list(raw.sources),
    srs: { ...newSrs(createdAt), ...(raw.srs as object | undefined) },
    createdAt,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : createdAt,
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
