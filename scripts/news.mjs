// 抓新闻：node scripts/news.mjs [--dry]
// GitHub Actions 每 6 小时跑一次（.github/workflows/news.yml）：BBC、NPR 读 RSS，CNN 读首页连结，
// 下载文章、抽出正文段落、估难度，写进她的 Firestore users/{LF_UID}/news/{id}（私人资料，全文不进仓库）。
// 正式模式的 log 只印数量（仓库是公开的，log 也看得到）；--dry 不连 Firestore，印出标题和难度给开发时检查。
import { readdirSync, readFileSync } from 'node:fs'
import { Readability } from '@mozilla/readability'
import { parseHTML } from 'linkedom'
import { articleId, cleanParagraphs, cleanUrl, cnnLinks, parseRss, plainText, SOURCES } from '../src/lib/feeds.ts'
import { estimateLevel, readingMinutes, tokenize } from '../src/lib/text.ts'

const DRY = process.argv.includes('--dry')
const SHOW = process.argv.includes('--show') // 干跑时印出每个来源第一篇的前三段
const HOURS = 72 // 只要 3 天内的
const PER_SOURCE = 15
const KEEP_DAYS = 7 // 没收藏的 7 天后删掉
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_6) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36'
const now = Date.now()
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function get(url) {
  const r = await fetch(url, { headers: { 'user-agent': UA, 'accept-language': 'en-US,en;q=0.9' }, signal: AbortSignal.timeout(20_000) })
  if (!r.ok) throw new Error(`${r.status} ${url}`)
  return r.text()
}

// ---------- 难度用的词频（public/dict 里的） ----------
const dictDir = new URL('../public/dict/', import.meta.url)
const frq = new Map()
const forms = new Map()
for (const f of readdirSync(dictDir).filter((f) => f.endsWith('.json'))) {
  const s = JSON.parse(readFileSync(new URL(f, dictDir), 'utf8'))
  for (const [w, e] of Object.entries(s.entries)) if (e.frq) frq.set(w, e.frq)
  for (const [f2, lemma] of Object.entries(s.forms)) forms.set(f2, lemma)
}
const rank = (w) => frq.get(w) ?? frq.get(forms.get(w))

// ---------- 抽正文 ----------
function extract(html) {
  const { document } = parseHTML(html)
  const meta = (p) => document.querySelector(`meta[property="${p}"]`)?.getAttribute('content') ?? document.querySelector(`meta[name="${p}"]`)?.getAttribute('content') ?? ''
  const info = { title: meta('og:title').replace(/\s*\|\s*CNN.*$/, ''), summary: meta('og:description'), published: Date.parse(meta('article:published_time')) }
  // 图片说明、摄影师（NPR 的第一段常常是图片说明）先拿掉
  for (const el of document.querySelectorAll('figure, figcaption, [class*="caption"], [class*="credit"]')) el.remove()
  const article = new Readability(document).parse()
  if (!article?.content) return { ...info, paragraphs: [] }
  const { document: body } = parseHTML(`<!doctype html><html><body>${article.content}</body></html>`)
  const title = info.title || article.title || ''
  const paragraphs = cleanParagraphs([...body.querySelectorAll('p')].map((p) => p.textContent ?? ''), title).slice(0, 80)
  return { ...info, title, paragraphs }
}

function toDoc(source, item, ex) {
  const words = ex.paragraphs.flatMap((p) => tokenize(p).filter((t) => t.word).map((t) => t.t))
  return {
    source,
    // CNN 的标题后面带「| CNN Business」这种
    title: plainText(item.title || ex.title).replace(/\s*\|\s*CNN.*$/, ''),
    summary: plainText(item.summary || ex.summary || ''),
    url: cleanUrl(item.url),
    published: item.published,
    fetchedAt: now,
    paragraphs: ex.paragraphs,
    level: estimateLevel(words, rank),
    words: words.length,
    minutes: readingMinutes(words.length),
  }
}

// ---------- 每个来源要抓哪些 ----------
async function candidates(source) {
  const s = SOURCES[source]
  if (s.feeds) {
    const items = new Map()
    for (const f of s.feeds) {
      try {
        for (const it of parseRss(await get(f))) if (!items.has(articleId(it.url))) items.set(articleId(it.url), it)
      } catch (e) {
        if (DRY) console.log(`  feed failed: ${f} ${e.message.slice(0, 80)}`)
      }
    }
    return [...items.values()].filter((it) => it.published >= now - HOURS * 3_600_000).sort((a, b) => b.published - a.published)
  }
  // CNN：首页连结（日期在网址里），标题和发布时间从文章页拿
  return cnnLinks(await get(s.home), now, 3).map((url) => ({ url, title: '', summary: '', published: NaN }))
}

// ---------- Firestore ----------
let db = null
let existing = new Map()
if (!DRY) {
  const { initializeApp, cert } = await import('firebase-admin/app')
  const { getFirestore } = await import('firebase-admin/firestore')
  const uid = process.env.LF_UID
  if (!uid || !process.env.FIREBASE_SERVICE_ACCOUNT) throw new Error('需要 LF_UID 和 FIREBASE_SERVICE_ACCOUNT')
  initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) })
  db = getFirestore().collection('users').doc(uid).collection('news')
  existing = new Map((await db.get()).docs.map((d) => [d.id, d.data()]))
}

// ---------- 跑 ----------
let total = 0
for (const source of Object.keys(SOURCES)) {
  let added = 0
  let skipped = 0
  try {
    const list = await candidates(source)
    for (const item of list) {
      if (added >= PER_SOURCE) break
      const id = articleId(item.url)
      const old = existing.get(id)
      if (old && old.fetchedAt > now - 24 * 3_600_000) {
        skipped++
        continue
      }
      try {
        const ex = extract(await get(item.url))
        if (!Number.isFinite(item.published)) item.published = ex.published
        if (!Number.isFinite(item.published) || item.published < now - HOURS * 3_600_000 || ex.paragraphs.length < 3) continue
        const doc = toDoc(source, item, ex)
        if (DRY) {
          console.log(`  ${source} ${doc.level} ${String(doc.minutes).padStart(2)}m ${String(doc.paragraphs.length).padStart(2)}p ${doc.title.slice(0, 60)}`)
          if (SHOW && added === 0) for (const p of doc.paragraphs.slice(0, 3)) console.log('      > ' + p.slice(0, 160))
        } else await db.doc(id).set(doc, { merge: true }) // merge：不碰 App 写的 readAt、saved
        added++
      } catch (e) {
        if (DRY) console.log(`  ${source} failed: ${e.message.slice(0, 80)}`)
      }
      await sleep(300)
    }
    console.log(`${source}: ${added} new, ${skipped} skipped`)
  } catch (e) {
    console.log(`${source}: 0 (error: ${String(e.message).slice(0, 100)})`)
  }
  total += added + skipped
}

// 清掉 7 天前、没收藏的
if (db) {
  const old = [...existing.entries()].filter(([, d]) => d.published < now - KEEP_DAYS * 86_400_000 && d.saved !== true)
  for (const [id] of old) await db.doc(id).delete()
  console.log(`cleanup: ${old.length} removed`)
}
if (!total) process.exit(1) // 全部来源都失败
