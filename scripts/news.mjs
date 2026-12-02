// 抓新闻：node scripts/news.mjs [--dry] [--show]
// GitHub Actions 每 6 小时跑一次（.github/workflows/news.yml）：BBC、NPR 读 RSS，CNN 读首页连结，
// 下载文章、抽出正文段落、估难度，写进她的 Firestore users/{LF_UID}/news/{id}（私人资料，全文不进仓库）。
// 拿不到全文的（付费墙、网站改版）只存标题、摘要和连结（partial），App 显示「去原网站看」。
// 正式模式的 log 只印数量和错误代码（仓库是公开的，log 也看得到）；--dry 不连 Firestore，印出标题和难度给开发时检查。
import { readdirSync, readFileSync } from 'node:fs'
import { Readability } from '@mozilla/readability'
import { parseHTML } from 'linkedom'
import { articleId, cleanParagraphs, cleanUrl, cnnLinks, isVideoUrl, parseRss, plainText, SOURCES } from '../src/lib/feeds.ts'
import { estimateLevel, readingMinutes, tokenize } from '../src/lib/text.ts'

const DRY = process.argv.includes('--dry')
const SHOW = process.argv.includes('--show') // 干跑时印出每个来源第一篇的前三段
const HOURS = 72 // 只要 3 天内的
const PER_SOURCE = 15
const KEEP_DAYS = 4 // 没收藏的 4 天后删掉（App 只显示 3 天内的）
const SOURCE_MS = 4.5 * 60_000 // 每个来源最多花 4.5 分钟（一个网站卡住不会拖垮其他来源）
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_6) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36'
const now = Date.now()
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

class HttpError extends Error {
  constructor(status, url) {
    super(`${status} ${url}`)
    this.code = String(status)
  }
}
async function get(url) {
  const r = await fetch(url, { headers: { 'user-agent': UA, 'accept-language': 'en-US,en;q=0.9' }, signal: AbortSignal.timeout(10_000) })
  if (!r.ok) throw new HttpError(r.status, url)
  return r.text()
}
const reason = (e) => e.code ?? (e.name === 'TimeoutError' ? 'timeout' : 'error')

// ---------- 设定 ----------
if (!DRY && (!process.env.LF_UID || !process.env.FIREBASE_SERVICE_ACCOUNT)) {
  // 钥匙还没设：说清楚就结束，不要每 6 小时寄一封失败通知
  console.log('not configured: need LF_UID and FIREBASE_SERVICE_ACCOUNT')
  process.exit(0)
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
  const title = info.title || article?.title || ''
  if (!article?.content) return { ...info, title, paragraphs: [] }
  const { document: body } = parseHTML(`<!doctype html><html><body>${article.content}</body></html>`)
  const paragraphs = cleanParagraphs([...body.querySelectorAll('p')].map((p) => p.textContent ?? ''), title).slice(0, 80)
  return { ...info, title, paragraphs }
}

// 全文：段落；拿不到全文（partial）：用摘要估难度
function toDoc(source, item, ex, partial) {
  const text = partial ? [item.summary || ex?.summary || ''] : ex.paragraphs
  const words = text.flatMap((p) => tokenize(p).filter((t) => t.word).map((t) => t.t))
  return {
    source,
    title: plainText(item.title || ex?.title || '').replace(/\s*\|\s*CNN.*$/, ''),
    summary: plainText(item.summary || ex?.summary || ''),
    url: cleanUrl(item.url),
    published: item.published,
    fetchedAt: now,
    paragraphs: partial ? [] : ex.paragraphs,
    partial,
    level: estimateLevel(words, rank),
    words: words.length,
    minutes: partial ? 1 : readingMinutes(words.length),
  }
}

// ---------- 每个来源要抓哪些（新的在前） ----------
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
    return [...items.values()].filter((it) => it.published >= now - HOURS * 3_600_000 && !isVideoUrl(it.url)).sort((a, b) => b.published - a.published)
  }
  // CNN：首页连结（日期在网址里，新的在前），标题和发布时间从文章页拿
  return cnnLinks(await get(s.home), now, 3)
    .sort((a, b) => b.localeCompare(a))
    .map((url) => ({ url, title: '', summary: '', published: NaN }))
}

// ---------- Firestore ----------
let db = null
let existing = new Map() // id → { data, updateTime }
if (!DRY) {
  const { initializeApp, cert } = await import('firebase-admin/app')
  const { getFirestore } = await import('firebase-admin/firestore')
  initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) })
  db = getFirestore().collection('users').doc(process.env.LF_UID).collection('news')
  existing = new Map((await db.get()).docs.map((d) => [d.id, { data: d.data(), updateTime: d.updateTime }]))
}

// ---------- 一个来源 ----------
async function runSource(source) {
  const r = { added: 0, partial: 0, skipped: 0, failed: new Map() }
  const fail = (e) => r.failed.set(reason(e), (r.failed.get(reason(e)) ?? 0) + 1)
  const deadline = Date.now() + SOURCE_MS
  const list = await candidates(source)
  let tries = 0
  for (const item of list) {
    if (r.added + r.partial >= PER_SOURCE || tries >= 2 * PER_SOURCE || Date.now() > deadline) break
    const id = articleId(item.url)
    // 已经有全文的不重抓；只有摘要的每次再试一次（说不定现在拿得到全文）
    const old = existing.get(id)?.data
    if (old && !old.partial) {
      r.skipped++
      continue
    }
    tries++
    try {
      let ex = null
      try {
        ex = extract(await get(item.url))
      } catch (e) {
        fail(e)
      }
      if (ex && !Number.isFinite(item.published)) item.published = ex.published
      if (!Number.isFinite(item.published) || item.published < now - HOURS * 3_600_000) continue
      const full = !!ex && ex.paragraphs.length >= 3
      // 拿不到全文：有摘要（RSS 或文章页的）才存成「只有摘要」，不然跳过
      if (!full && !(item.summary || ex?.summary)) continue
      const doc = toDoc(source, item, ex, !full)
      if (DRY) {
        console.log(`  ${source} ${doc.level} ${String(doc.minutes).padStart(2)}m ${String(doc.paragraphs.length).padStart(2)}p ${full ? '' : '[summary] '}${doc.title.slice(0, 60)}`)
        if (SHOW && r.added === 0 && full) for (const p of doc.paragraphs.slice(0, 3)) console.log('      > ' + p.slice(0, 160))
      } else await db.doc(id).set(doc, { merge: true }) // merge：不碰 App 写的 readAt、saved
      if (full) r.added++
      else r.partial++
    } catch (e) {
      fail(e)
    } finally {
      await sleep(300)
    }
  }
  return r
}

// ---------- 跑：三个来源同时跑，各自有时间上限 ----------
const sources = Object.keys(SOURCES)
const results = await Promise.allSettled(sources.map(runSource))
let wrote = 0
let broken = 0
results.forEach((res, i) => {
  if (res.status === 'rejected') {
    broken++
    console.log(`${sources[i]}: 0 (error: ${String(res.reason?.message ?? res.reason).slice(0, 100)})`)
    return
  }
  const r = res.value
  wrote += r.added + r.partial
  const failed = [...r.failed].map(([k, n]) => `${k}×${n}`).join(' ')
  console.log(`${sources[i]}: ${r.added} new, ${r.partial} summary-only, ${r.skipped} skipped${failed ? `, failed ${failed}` : ''}`)
})

// 清掉 4 天前、没收藏的。删的时候确认这份从开始跑到现在没被改过（她刚好收藏了就不删）
if (db) {
  let removed = 0
  for (const [id, { data, updateTime }] of existing) {
    const when = data.published ?? data.fetchedAt ?? 0
    if (when >= now - KEEP_DAYS * 86_400_000 || data.saved === true) continue
    try {
      await db.doc(id).delete({ lastUpdateTime: updateTime })
      removed++
    } catch {
      // 被改过（例如刚被收藏）：留着，下次再看
    }
  }
  console.log(`cleanup: ${removed} removed`)
}
// 全部来源都坏了，或者一篇都没写进去而且每个来源都有失败：让这次排程显示失败
if (broken === sources.length || (wrote === 0 && results.every((r) => r.status === 'rejected' || r.value.failed.size))) process.exit(1)
