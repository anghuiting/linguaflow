import { DATA_VERSION } from './version'

// 离线词典：scripts/build-dict.mjs 从 ECDICT（MIT）产生 public/dict/{a..z,_}.json，按字的第一个字母分档。
// 查一个字只下载那一档，下载过的由 service worker 存起来，之后没网也能查

// x：这个原形的所有变形（went、gone…），变形可能在别的字母档，挖空时要用
export type DictEntry = { w: string; ipa?: string; pos?: string; zh: string[]; en: string[]; tags: string[]; frq?: number; x?: string[] }
// forms：变形 → 原形（arrived → arrive）
export type Shard = { entries: Record<string, DictEntry>; forms: Record<string, string> }
// 例句：from 是出处（Tatoeba 的授权要求保留）
export type Example = { en: string; zh?: string; from: string }
export type Found = { entry: DictEntry; lemma?: DictEntry }
export type Lookup = ({ status: 'found' } & Found) | { status: 'missing'; suggestions: string[] } | { status: 'offline' }

// 查词用的写法：小写、弯引号变直的、头尾的标点去掉、中间连续空白变一个（字中间的 ' 和 - 留着）
export function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/[’‘`´]/g, "'")
    .replace(/[“”"]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
}

export const shardKey = (key: string) => (/^[a-z]/.test(key) ? key[0] : '_')

export function findIn(shard: Shard, key: string): Found | null {
  const own = shard.entries[key]
  const base = shard.forms[key]
  const lemma = base && base !== key ? shard.entries[base] : undefined
  if (own) return lemma ? { entry: own, lemma } : { entry: own }
  return lemma ? { entry: lemma } : null
}

// 拼错时的建议：同一档里距离（可以对调相邻两个字母）不超过 2 的，近的在前，一样近的常用的在前
export function suggest(shard: Shard, key: string, max = 5): string[] {
  const out: { w: string; d: number; f: number }[] = []
  for (const w of Object.keys(shard.entries)) {
    if (Math.abs(w.length - key.length) > 2) continue
    const d = distance(key, w)
    if (d > 0 && d <= 2) out.push({ w, d, f: shard.entries[w].frq || Infinity })
  }
  return out
    .sort((a, b) => a.d - b.d || a.f - b.f || a.w.localeCompare(b.w))
    .slice(0, max)
    .map((x) => x.w)
}

// 一个原形的所有变形（例句挖空时，句子里可能是 arrived 而不是 arrive）
export const formsOf = (shard: Shard, lemma: string) => [...new Set([...(shard.entries[lemma]?.x ?? []), ...Object.keys(shard.forms).filter((f) => shard.forms[f] === lemma)])]

// Damerau-Levenshtein（相邻两个字母对调算 1）
export function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
    }
  return d[a.length][b.length]
}

const cache = new Map<string, Promise<Shard>>()
// 下载一档；失败了不记住（下次有网再试）
export function loadShard(k: string): Promise<Shard> {
  let p = cache.get(k)
  if (!p) {
    p = fetch(`${import.meta.env.BASE_URL}dict/${k}.json?v=${DATA_VERSION}`).then((r) => {
      // 没有这一档（不该发生）：当作空的，不要说成没网
      if (r.status === 404) return { entries: {}, forms: {} }
      if (!r.ok) throw new Error(`dict ${k}: ${r.status}`)
      return r.json() as Promise<Shard>
    })
    p.catch(() => cache.delete(k))
    cache.set(k, p)
  }
  return p
}

// 找一个字：变形的原形可能在别的字母档（went → go），要再读那一档
async function find(key: string, load: (k: string) => Promise<Shard>): Promise<{ found: Found | null; shard: Shard }> {
  const shard = await load(shardKey(key))
  const own = shard.entries[key]
  const base = shard.forms[key]
  let lemma: DictEntry | undefined
  if (base && base !== key) lemma = (shardKey(base) === shardKey(key) ? shard : await load(shardKey(base))).entries[base]
  const found = own ? (lemma ? { entry: own, lemma } : { entry: own }) : lemma ? { entry: lemma } : null
  return { found, shard }
}

// 缩写：U.S. 拿掉点会变成 us（我们），要另外对应
const ALIAS: Record<string, string> = { 'u.s': 'usa', 'u.s.a': 'usa', 'u.k': 'uk' }

export async function lookup(text: string, load: (k: string) => Promise<Shard> = loadShard): Promise<Lookup> {
  const n = normalize(text)
  const key = ALIAS[n.replace(/'s$/, '').replace(/\.+$/, '')] ?? n
  if (!key) return { status: 'missing', suggestions: [] }
  try {
    const { found, shard } = await find(key, load)
    if (found) return { status: 'found', ...found }
    // 所有格（wit's、Tom's）：拿掉 's 再找一次
    if (key.endsWith("'s")) {
      const again = await find(key.slice(0, -2), load)
      if (again.found) return { status: 'found', ...again.found }
    }
    return { status: 'missing', suggestions: suggest(shard, key) }
  } catch {
    return { status: 'offline' }
  }
}
