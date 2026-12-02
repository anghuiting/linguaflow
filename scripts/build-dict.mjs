// 用法：node scripts/build-dict.mjs [频率门槛，预设 40000]
// 产生 public/dict/{a..z,_}.json（离线词典）和 public/books/ielts.json、toefl.json（带例句）。
// 原始资料先下载到 scripts/.cache/（不进仓库）：
//   ecdict.csv            https://raw.githubusercontent.com/skywind3000/ECDICT/master/ecdict.csv （MIT）
//   cmn-eng_links.tsv     https://downloads.tatoeba.org/exports/per_language/cmn/cmn-eng_links.tsv.bz2 （CC BY 2.0 FR，解压）
//   cmn_sentences.tsv     https://downloads.tatoeba.org/exports/per_language/cmn/cmn_sentences.tsv.bz2
//   eng_sentences.tsv     https://downloads.tatoeba.org/exports/per_language/eng/eng_sentences.tsv.bz2
//   transcriptions.csv    https://downloads.tatoeba.org/exports/transcriptions.tar.bz2 （解压；每句中文的简体版本）
// 例句档不在时只印警告，词书照样产出（没有例句）
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'

const LIMIT = Number(process.argv[2] ?? 40000)
const root = new URL('..', import.meta.url).pathname
const cache = `${root}scripts/.cache/`
const MAX_BYTES = 12 * 1024 * 1024

// 和 src/lib/dict.ts 的 normalize、shardKey 一样
const normalize = (s) =>
  s
    .toLowerCase()
    .replace(/[’‘`´]/g, "'")
    .replace(/[“”"]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
const shardKey = (k) => (/^[a-z]/.test(k) ? k[0] : '_')

// ---------- CSV（栏位可能有引号、逗号）----------
function* csvRows(text) {
  let row = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') (cell += '"'), i++
        else quoted = false
      } else cell += c
    } else if (c === '"') quoted = true
    else if (c === ',') row.push(cell), (cell = '')
    else if (c === '\n') {
      row.push(cell)
      yield row
      row = []
      cell = ''
    } else if (c !== '\r') cell += c
  }
  if (cell || row.length) yield [...row, cell]
}

// ---------- 词典 ----------
const csv = readFileSync(`${cache}ecdict.csv`, 'utf8')
const rows = csvRows(csv)
const head = rows.next().value
const col = Object.fromEntries(head.map((h, i) => [h, i]))
const lines = (s, n, max) =>
  (s || '')
    .split('\\n')
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, n)
    .map((x) => (x.length > max ? x.slice(0, max - 1) + '…' : x))

const entries = new Map() // key → { entry, rank }
// 短语动词（figure out、give up）：ECDICT 里没有频率和标签，先收起来，最后只留「常用动词 + 介副词」的
const PARTICLES = new Set('up out off over on in down away back around round through into along about by for after with across apart ahead behind forward together'.split(' '))
const phrasal = []
const formsOf = new Map() // 变形 → 原形
const num = (s) => Number(s) || 0
for (const r of rows) {
  const word = r[col.word]
  if (!word) continue
  const tags = (r[col.tag] || '').split(' ').filter(Boolean)
  const frq = num(r[col.frq])
  const bnc = num(r[col.bnc])
  const collins = num(r[col.collins])
  const oxford = num(r[col.oxford])
  const exchange = r[col.exchange] || ''
  const key = normalize(word)
  // 变形：原形的 exchange 列出 p:过去式/d:过去分词/i:现在分词/3:第三人称/r:比较级/t:最高级/s:复数
  for (const part of exchange.split('/')) {
    const [t, f] = part.split(':')
    if (f && 'pdi3rts'.includes(t)) {
      const fk = normalize(f)
      if (fk && fk !== key && !formsOf.has(fk)) formsOf.set(fk, key)
    }
    if (t === '0' && f) {
      const lk = normalize(f)
      if (lk && lk !== key && !formsOf.has(key)) formsOf.set(key, lk)
    }
  }
  const keep = tags.length || (frq > 0 && frq <= LIMIT) || (bnc > 0 && bnc <= LIMIT) || collins > 0 || oxford === 1
  const zh = lines(r[col.translation], 4, 80)
  const parts = key.split(' ')
  if (!keep && zh.length && !zh[0].startsWith('[网络]') && parts.length >= 2 && parts.length <= 3 && parts.slice(1).every((p) => PARTICLES.has(p))) {
    phrasal.push({ head: parts[0], entry: { w: key, zh, en: lines(r[col.definition], 2, 120), tags: [] } })
    continue
  }
  if (!keep || !key || !zh.length) continue
  // 有 [网络] 的行排最后
  zh.sort((a, b) => Number(a.startsWith('[网络]')) - Number(b.startsWith('[网络]')))
  const entry = { w: key, zh, en: lines(r[col.definition], 2, 120), tags }
  if (r[col.phonetic]) entry.ipa = r[col.phonetic]
  const pos = /^([a-z]+)\./.exec(zh[0])?.[1]
  if (pos) entry.pos = pos
  if (frq) entry.frq = frq
  // 同一个 key（May / may）留比较常用、原本就是小写的那个
  const rank = (word === key ? 0 : 1e9) + (frq || bnc || 1e8)
  const prev = entries.get(key)
  if (!prev || rank < prev.rank) entries.set(key, { entry, rank })
}

// 短语动词：第一个字是常用动词（频率前 3000）才留
let phrasalKept = 0
for (const { head, entry } of phrasal) {
  const h = entries.get(head)?.entry
  if (h?.frq && h.frq <= 3000 && !entries.has(entry.w)) {
    entries.set(entry.w, { entry, rank: 1e9 })
    phrasalKept++
  }
}
console.log(`phrasal verbs: ${phrasalKept}`)

// 每个原形带上自己的变形（went 在 w 档、go 在 g 档；挖空时要知道 go 的变形有 went）
const formsByLemma = new Map()
for (const [f, lemma] of formsOf) if (entries.has(lemma) && f !== lemma) formsByLemma.set(lemma, [...(formsByLemma.get(lemma) ?? []), f])
for (const [lemma, list] of formsByLemma) entries.get(lemma).entry.x = list

// 每个字母都有一档，「_」放数字、符号开头的（就算是空的也写出来，查不到才不会被当成没网）
const shards = Object.fromEntries([...'abcdefghijklmnopqrstuvwxyz_'].map((k) => [k, { entries: {}, forms: {} }]))
for (const [k, { entry }] of entries) shards[shardKey(k)].entries[k] = entry
for (const [f, lemma] of formsOf) if (entries.has(lemma) && f !== lemma) shards[shardKey(f)].forms[f] = lemma

const dictDir = `${root}public/dict/`
// 只清掉旧的 .json（LICENSE-ECDICT.txt 要留着）
mkdirSync(dictDir, { recursive: true })
for (const f of readdirSync(dictDir)) if (f.endsWith('.json')) rmSync(dictDir + f)
let total = 0
for (const [k, s] of Object.entries(shards).sort()) {
  const file = `${dictDir}${k}.json`
  writeFileSync(file, JSON.stringify(s))
  total += statSync(file).size
}
console.log(`dict: ${entries.size} entries, ${formsOf.size} forms, ${Object.keys(shards).length} files, ${(total / 1048576).toFixed(1)} MB (limit ${LIMIT})`)
if (total > MAX_BYTES) {
  console.error(`太大了（上限 12 MB）：改用较小的门槛重跑，例如 node scripts/build-dict.mjs 30000`)
  process.exit(1)
}

// ---------- 例句（Tatoeba）----------
const files = ['cmn-eng_links.tsv', 'cmn_sentences.tsv', 'eng_sentences.tsv', 'transcriptions.csv'].map((f) => cache + f)
const examples = new Map() // 原形 → [{ en, zh, from, n }]
if (files.every(existsSync)) {
  // 中文一律用简体：原句是繁体的，transcriptions 里有它的简体版本（script = Hans）
  const hans = new Map()
  for (const l of readFileSync(files[3], 'utf8').split('\n')) {
    const [id, lang, script, , text] = l.split('\t')
    if (lang === 'cmn' && script === 'Hans' && text) hans.set(id, text)
  }
  const cmn = new Map()
  for (const l of readFileSync(files[1], 'utf8').split('\n')) {
    const [id, , text] = l.split('\t')
    if (text) cmn.set(id, hans.get(id) ?? text)
  }
  const zhOf = new Map() // 英文句 id → 简体中文
  for (const l of readFileSync(files[0], 'utf8').split('\n')) {
    const [c, e] = l.split('\t')
    if (cmn.has(c) && !zhOf.has(e)) zhOf.set(e, cmn.get(c))
  }
  for (const l of readFileSync(files[2], 'utf8').split('\n')) {
    const [id, , en] = l.split('\t')
    if (!en || !zhOf.has(id)) continue
    const words = en.toLowerCase().match(/[a-z]+(?:'[a-z]+)?/g) ?? []
    if (words.length < 4 || words.length > 16) continue
    const ex = { en, zh: zhOf.get(id), from: `Tatoeba #${id}`, n: words.length }
    for (const w of new Set(words.map((w) => formsOf.get(w) ?? w))) {
      const list = examples.get(w) ?? []
      list.push(ex)
      examples.set(w, list)
    }
  }
  console.log(`examples: ${zhOf.size} sentence pairs indexed`)
} else console.warn('⚠️ 找不到 Tatoeba 例句档，词书不带例句')

// ---------- 词书 ----------
const booksDir = `${root}public/books/`
mkdirSync(booksDir, { recursive: true })
// 口语表达书里已经有的字（bet、extra、chill）不再放进雅思、托福：同一个词只从一个地方来，口语意思和词典意思会合在一起
const expressionWords = new Set(JSON.parse(readFileSync(`${booksDir}expressions.json`, 'utf8')).items.map((x) => normalize(x.text)))
for (const [id, name] of [['ielts', 'IELTS'], ['toefl', 'TOEFL']]) {
  const list = [...entries.values()]
    .map((x) => x.entry)
    // 不要初级的：中考（zk）就有的基础词拿掉
    .filter((e) => e.tags.includes(id) && !e.tags.includes('zk') && !expressionWords.has(e.w))
    .sort((a, b) => (a.frq || Infinity) - (b.frq || Infinity) || a.w.localeCompare(b.w))
  const words = list.map((e) => {
    const ex = (examples.get(e.w) ?? [])
      .slice()
      .sort((a, b) => a.n - b.n)
      .slice(0, 2)
      .map(({ en, zh, from }) => ({ en, zh, from }))
    return ex.length ? { w: e.w, ex } : { w: e.w }
  })
  writeFileSync(`${booksDir}${id}.json`, JSON.stringify({ id, name, words }))
  console.log(`${id}: ${words.length} words, ${words.filter((w) => w.ex).length} with examples`)
}
