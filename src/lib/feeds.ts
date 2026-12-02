// 新闻来源的解析（scripts/news.mjs 用；这个档不 import 别的档，Node 可以直接跑）

export type FeedItem = { title: string; url: string; summary: string; published: number }
export type SourceId = 'bbc' | 'cnn' | 'npr'

// VOA 英文新闻 2025-03 起停更，用 NPR 代替；CNN 官方 RSS 2024 起停更，从首页抓连结
export const SOURCES: Record<SourceId, { name: string; feeds?: string[]; home?: string }> = {
  bbc: {
    name: 'BBC',
    feeds: [
      'https://feeds.bbci.co.uk/news/rss.xml',
      'https://feeds.bbci.co.uk/news/world/rss.xml',
      'https://feeds.bbci.co.uk/news/technology/rss.xml',
      'https://feeds.bbci.co.uk/news/entertainment_and_arts/rss.xml',
      'https://feeds.bbci.co.uk/news/health/rss.xml',
      'https://feeds.bbci.co.uk/news/science_and_environment/rss.xml',
    ],
  },
  cnn: { name: 'CNN', home: 'https://edition.cnn.com/' },
  npr: {
    name: 'NPR',
    feeds: ['https://feeds.npr.org/1001/rss.xml', 'https://feeds.npr.org/1004/rss.xml', 'https://feeds.npr.org/1019/rss.xml', 'https://feeds.npr.org/1008/rss.xml', 'https://feeds.npr.org/1128/rss.xml'],
  },
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', mdash: '—', ndash: '–', hellip: '…' }
const decode = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) =>
    e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : (ENTITIES[e.toLowerCase()] ?? m),
  )
// 去 CDATA、HTML 标签、实体，空白合成一个
export const plainText = (s: string) => decode(s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim()
const tag = (item: string, name: string) => item.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`))?.[1] ?? ''

export function parseRss(xml: string): FeedItem[] {
  const out: FeedItem[] = []
  for (const [, item] of xml.matchAll(/<item[\s>]([\s\S]*?)<\/item>/g)) {
    const published = Date.parse(plainText(tag(item, 'pubDate')))
    const url = plainText(tag(item, 'link'))
    if (!Number.isFinite(published) || !url) continue
    out.push({ title: plainText(tag(item, 'title')), url, summary: plainText(tag(item, 'description')), published })
  }
  return out
}

// CNN 首页上的文章连结（网址里有日期）：days 天内的，不要影片、直播、图集
export function cnnLinks(html: string, now: number, days: number): string[] {
  const out = new Set<string>()
  for (const [, path, y, m, d] of html.matchAll(/href="(\/(\d{4})\/(\d{2})\/(\d{2})\/[^"#?]+)"/g)) {
    if (isVideoUrl(path)) continue
    if (new Date(+y, +m - 1, +d).getTime() < now - days * 86_400_000) continue
    out.add('https://edition.cnn.com' + path)
  }
  return [...out]
}

// 去掉参数、# 和结尾的斜线；http 改 https；bbc.com 和 bbc.co.uk 是同一篇
export const cleanUrl = (url: string) =>
  url
    .replace(/[?#].*$/, '')
    .replace(/^http:/, 'https:')
    .replace(/^https:\/\/(www\.)?bbc\.com\//, 'https://www.bbc.co.uk/')
    .replace(/(.)\/$/, '$1')
    .replace(/^(https:\/\/[^/]+)$/, '$1/')

// 影片、直播、图集：没有文章可以读
export const isVideoUrl = (url: string) => /\/(videos?|av|gallery|live-news)\//.test(url)

// 文章 id：去掉参数后的网址算 FNV-1a 64 位元（同一篇不会存两份）
export function articleId(url: string): string {
  let h = 0xcbf29ce484222325n
  for (const ch of cleanUrl(url)) {
    h ^= BigInt(ch.codePointAt(0)!)
    h = (h * 0x100000001b3n) & 0xffffffffffffffffn
  }
  return h.toString(16).padStart(16, '0')
}

// 抽出来的段落：拿掉太短的（图片说明）、全部大写的、订阅和广告、网站的提示、和标题一样的、重复的
const JUNK = /^(sign up|get our|read more|watch:|image source|copyright|something isn.t loading)/i
// 记者署名、更新说明（出现在段落里任何地方）
const NOTE = /contributed to this (report|article|story)|this (headline and )?story (has|have) been updated/i
export function cleanParagraphs(ps: string[], title = ''): string[] {
  const seen = new Set<string>([title.replace(/\s+/g, ' ').trim()])
  return ps
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter((p) => {
      if (p.length < 40 || !/[a-z]/.test(p) || JUNK.test(p) || NOTE.test(p) || seen.has(p)) return false
      seen.add(p)
      return true
    })
}
