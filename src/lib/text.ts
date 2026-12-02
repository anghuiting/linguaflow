// 文章的文字工具（App 和 scripts/news.mjs 都用，所以这个档不 import 别的档）

export type Token = { t: string; word: boolean }

// 网址 | U.S. 这种缩写 | 英文字（字中间可以有 ' ’ -）；其他（空白、标点、数字）都是不能点的
const RE = /(https?:\/\/\S+|www\.\S+)|((?:[A-Za-z]\.){2,})|([A-Za-z](?:[A-Za-z]|['’](?=[A-Za-z])|-(?=[A-Za-z]))*)/g

// 把一段拆成可以点的字和其他；全部的 t 接起来就是原文
export function tokenize(paragraph: string): Token[] {
  const out: Token[] = []
  let last = 0
  for (const m of paragraph.matchAll(RE)) {
    if (m.index > last) out.push({ t: paragraph.slice(last, m.index), word: false })
    out.push({ t: m[0], word: !m[1] })
    last = m.index + m[0].length
  }
  if (last < paragraph.length) out.push({ t: paragraph.slice(last), word: false })
  return out
}

// index 那个位置所在的那一句（存词时连同这句一起存）
export function sentenceAt(paragraph: string, index: number): string {
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    for (const s of new Intl.Segmenter('en', { granularity: 'sentence' }).segment(paragraph))
      if (index >= s.index && index < s.index + s.segment.length) return s.segment.trim()
  }
  const start = Math.max(0, ...[...paragraph.slice(0, index).matchAll(/[.!?]\s+/g)].map((m) => m.index + m[0].length))
  const end = paragraph.slice(index).search(/[.!?](\s|$)/)
  return paragraph.slice(start, end < 0 ? undefined : index + end + 1).trim()
}

// 点一个字时，可能是短语的一部分（figure out、give up）：往后两个字、往后三个字、往前一个字
export function phraseCandidates(words: string[], i: number): string[] {
  const w = words.map((x) => x.toLowerCase())
  const out: string[] = []
  if (i + 1 < w.length) out.push(`${w[i]} ${w[i + 1]}`)
  if (i + 2 < w.length) out.push(`${w[i]} ${w[i + 1]} ${w[i + 2]}`)
  if (i > 0) out.push(`${w[i - 1]} ${w[i]}`)
  return out
}

// 学英文的人一分钟大概读 120 个字
export const readingMinutes = (wordCount: number) => Math.max(1, Math.ceil(wordCount / 120))

// 估难度：小写开头的字里（大写开头的多半是人名地名），不在最常用 5000 字里的比例
export function estimateLevel(words: string[], rank: (w: string) => number | undefined): 'B1' | 'B2' | 'C1' {
  const list = words.filter((w) => /^[a-z]/.test(w)).map((w) => w.toLowerCase())
  if (!list.length) return 'B1'
  const hard = list.filter((w) => {
    const r = rank(w)
    return r === undefined || r > 5000
  }).length
  const ratio = hard / list.length
  return ratio < 0.08 ? 'B1' : ratio < 0.15 ? 'B2' : 'C1'
}
