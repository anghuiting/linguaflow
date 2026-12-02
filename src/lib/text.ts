// 文章的文字工具（App 和 scripts/news.mjs 都用，所以这个档不 import 别的档）

export type Token = { t: string; word: boolean }

// 网址、网域（cnn.com）| U.S. 这种缩写（可以带 's）| 字（字中间可以有 ' ’ -，café、José 这种字母也算）；
// 其他（空白、标点、数字）都是不能点的
const RE = /(https?:\/\/\S+|www\.\S+|\b[\p{L}\d-]+\.(?:com|org|net|gov|edu|io|co\.uk)\b\S*)|((?:\p{L}\.){2,}(?:['’]s)?)|(\p{L}(?:\p{L}|['’](?=\p{L})|-(?=\p{L}))*)/gu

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

// 句子结尾看起来像缩写（U.S.、Sen.、Gov.、Jan.、Calif.）：其实还没结束，跟下一句接起来
const ABBR =
  /(?:\b\p{L}\.){2,}$|\b(?:Mr|Mrs|Ms|Dr|Sen|Rep|Gov|Gen|Lt|Col|Capt|St|Jr|Sr|Prof|Jan|Feb|Mar|Apr|Aug|Sept|Sep|Oct|Nov|Dec|No|vs|Inc|Corp|Co|Ltd|Ala|Ariz|Ark|Calif|Colo|Conn|Del|Fla|Ga|Ill|Ind|Kan|Ky|La|Md|Mass|Mich|Minn|Miss|Mo|Mont|Neb|Nev|Okla|Ore|Pa|Tenn|Tex|Va|Vt|Wash|Wis|Wyo)\.$/u

function sentences(p: string): { index: number; text: string }[] {
  let raw: { index: number; text: string }[]
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) raw = [...new Intl.Segmenter('en', { granularity: 'sentence' }).segment(p)].map((s) => ({ index: s.index, text: s.segment }))
  else {
    raw = []
    let start = 0
    for (const m of p.matchAll(/[.!?]["”’)]*\s+/g)) {
      raw.push({ index: start, text: p.slice(start, m.index + m[0].length) })
      start = m.index + m[0].length
    }
    if (start < p.length) raw.push({ index: start, text: p.slice(start) })
  }
  const out: { index: number; text: string }[] = []
  for (const s of raw) {
    const prev = out.at(-1)
    if (prev && ABBR.test(prev.text.trim())) prev.text += s.text
    else out.push({ ...s })
  }
  return out
}

// index 那个位置所在的那一句（存词时连同这句一起存）
export function sentenceAt(paragraph: string, index: number): string {
  const s = sentences(paragraph).find((x) => index >= x.index && index < x.index + x.text.length)
  return (s?.text ?? paragraph).trim()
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
// world's → world、don't → do、ex-wife → ex + wife（每一部分都常用才算简单）
const base = (w: string) =>
  w
    .toLowerCase()
    .replace(/’/g, "'")
    .replace(/^(can|won)'t$/, (_, x: string) => (x === 'won' ? 'will' : 'can'))
    .replace(/n't$|'(s|re|ve|ll|d|m)$/, '')
export function estimateLevel(words: string[], rank: (w: string) => number | undefined): 'B1' | 'B2' | 'C1' {
  const list = words.filter((w) => /^\p{Ll}/u.test(w)).map(base)
  if (!list.length) return 'B1'
  const hardWord = (w: string) => {
    const r = rank(w)
    return r === undefined || r > 5000
  }
  const hard = list.filter((w) => w.split('-').some(hardWord)).length
  const ratio = hard / list.length
  return ratio < 0.08 ? 'B1' : ratio < 0.15 ? 'B2' : 'C1'
}
