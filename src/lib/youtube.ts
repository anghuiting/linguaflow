// YouTube：认连结、搜索（她自己的钥匙，放 header 不放网址）、错误说明。不 import 别的档
const API = 'https://www.googleapis.com/youtube/v3'
const HOSTS = ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com']
const ID = /^[\w-]{11}$/

// "90"、"90s"、"1m30s"、"1h2m3s" → 秒；看不懂 → undefined
function seconds(t: string | null): number | undefined {
  if (!t) return undefined
  if (/^\d+$/.test(t)) return Number(t)
  const m = t.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/)
  if (!m) return undefined
  return Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0)
}

// 贴进来的文字里的 YouTube 连结（可能前后夹着标题等文字）
function youtubeUrls(input: string): URL[] {
  const out: URL[] = []
  for (const w of input.trim().split(/\s+/)) {
    try {
      const u = new URL(/^https?:\/\//i.test(w) ? w : `https://${w}`)
      const host = u.hostname.toLowerCase()
      if (host === 'youtu.be' || HOSTS.includes(host)) out.push(u)
    } catch {
      // 不是连结
    }
  }
  return out
}

function videoOf(u: URL): { id: string; t?: number } | null {
  const path = u.pathname.split('/').filter(Boolean)
  const id = u.hostname.toLowerCase() === 'youtu.be' ? path[0] : path[0] === 'watch' ? (u.searchParams.get('v') ?? undefined) : ['shorts', 'live', 'embed'].includes(path[0]) ? path[1] : undefined
  if (!id || !ID.test(id)) return null
  const t = seconds(u.searchParams.get('t') ?? u.searchParams.get('start'))
  return t === undefined ? { id } : { id, t }
}

// 贴进来的 YouTube 连结 → 影片 id（和从第几秒开始）；没有影片连结就 null（拿去当搜索字）
export function videoIdOf(input: string): { id: string; t?: number } | null {
  for (const u of youtubeUrls(input)) {
    const v = videoOf(u)
    if (v) return v
  }
  return null
}

// 是 YouTube 连结、但不是一支影片（播放清单、频道、首页）：告诉她怎么拿影片连结；其他情况 null
export function linkProblem(input: string): string | null {
  if (videoIdOf(input)) return null
  const u = youtubeUrls(input)[0]
  if (!u) return null
  const first = u.pathname.split('/').filter(Boolean)[0] ?? ''
  const what = first === 'playlist' ? '这是播放清单的连结' : first.startsWith('@') || ['channel', 'c', 'user'].includes(first) ? '这是频道的连结' : '这个 YouTube 连结'
  return `${what}，不是一支影片。打开一支影片，按「分享 → 复制连结」，再贴到这里。`
}

// 这些错误换个时间也播不了（连结不对、影片没了、不让嵌入）
export const unplayable = (code: number) => [2, 100, 101, 150].includes(code)

// 'PT1H2M3S' → 3723；看不懂 → 0
export function isoSeconds(iso: string): number {
  const m = iso.match(/^P(?:\d+D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/)
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : 0
}

export const thumbOf = (id: string) => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`

// 播放器 onError 的代码 → 给她看的话
export function playerError(code: number): string {
  if (code === 2) return '连结好像不对'
  if (code === 100) return '找不到这支影片（可能删掉了或不公开）'
  if (code === 101 || code === 150) return '这支影片的作者不让在别的网站播放，可以去 YouTube 看'
  return `影片播不了（错误 ${code}）`
}

export type Hit = { id: string; title: string; channel: string; thumb: string; seconds: number }

export class YoutubeError extends Error {}

// 搜索出错时给她看的话（status 0 = 没网）
export function youtubeError(status: number, body: string): string {
  if (status === 0) return '没网，连网后再搜索'
  if (/quotaExceeded/.test(body)) return '今天的搜索次数用完了，可以先贴连结'
  if (/API key not valid|keyInvalid/i.test(body)) return '钥匙好像不对，去 Me 重新贴一次'
  if (/accessNotConfigured|has not been used/.test(body)) return '这个项目还没启用 YouTube Data API v3'
  if (/REFERRER|referer/.test(body)) return '这把钥匙不能在这个网址用（要允许 https://anghuiting.github.io/*）'
  return `搜索失败（错误 ${status}）`
}

async function get(path: string, key: string) {
  let r: Response
  try {
    r = await fetch(`${API}/${path}`, { headers: { 'x-goog-api-key': key } })
  } catch {
    throw new YoutubeError(youtubeError(0, ''))
  }
  const body = await r.text()
  if (!r.ok) throw new YoutubeError(youtubeError(r.status, body))
  return JSON.parse(body)
}

// API 回来的标题是 HTML 编码过的（&#39;、&amp;）
const ENTITIES: Record<string, string> = { '&amp;': '&', '&#39;': "'", '&quot;': '"', '&lt;': '<', '&gt;': '>' }
const decode = (s: string) => s.replace(/&(amp|#39|quot|lt|gt);/g, (e) => ENTITIES[e])

// 搜索：只要能嵌入播放的影片、英文优先；再用 videos.list 拿长度（直播的长度是 0，拿掉）
export async function searchVideos(q: string, key: string): Promise<Hit[]> {
  const p = new URLSearchParams({ part: 'snippet', type: 'video', videoEmbeddable: 'true', relevanceLanguage: 'en', maxResults: '15', q })
  const found = ((await get(`search?${p}`, key)).items ?? []) as { id: { videoId: string }; snippet: { title: string; channelTitle: string; thumbnails: { medium: { url: string } } } }[]
  if (!found.length) return []
  const ids = found.map((x) => x.id.videoId)
  const details = ((await get(`videos?part=contentDetails&id=${ids.join(',')}`, key)).items ?? []) as { id: string; contentDetails: { duration: string } }[]
  const len = new Map(details.map((d) => [d.id, isoSeconds(d.contentDetails.duration)]))
  return found
    .map((x) => ({ id: x.id.videoId, title: decode(x.snippet.title), channel: decode(x.snippet.channelTitle), thumb: x.snippet.thumbnails.medium.url, seconds: len.get(x.id.videoId) ?? 0 }))
    .filter((h) => h.seconds > 0)
}

// 存钥匙之前先试一次（只用 1 单位的额度）
export async function checkYoutubeKey(key: string): Promise<void> {
  await get('videos?part=id&id=dQw4w9WgXcQ', key)
}
