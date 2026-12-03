// AI 字幕：Gemini 听公开的 YouTube 影片，3 分钟一段写出带时间的字幕（2026-12-03 试验过的做法，见设计文件 8.4）
import type { Subs } from '../types'
import { dateKey } from './days'
import { GeminiError, generate, modelsFor, rankModels } from './gemini'

export type Line = { t: number; text: string } // t：从影片开头算的秒数
export const SEG = 180
export const AHEAD = 360
export const segOf = (sec: number) => Math.floor(sec / SEG)

// 这一段从第几秒听到第几秒（最后一段到影片结尾；长度还不知道就整整一段）
export function segmentRange(seg: number, duration: number): [number, number] {
  return [seg * SEG, duration > 0 ? Math.min((seg + 1) * SEG, Math.floor(duration)) : (seg + 1) * SEG]
}

// 还要听写哪几段：在播时准备到 6 分钟后，暂停时只要现在这段
export function segsToFetch(pos: number, duration: number, done: number[], playing: boolean): number[] {
  const first = segOf(pos)
  const last = playing ? segOf(Math.min(pos + AHEAD, duration > 0 ? duration - 0.5 : Infinity)) : first
  const out: number[] = []
  for (let s = first; s <= last; s++) if (!done.includes(s)) out.push(s)
  return out
}

export const PROMPT =
  'Transcribe every word spoken in English in this part of the video, verbatim (keep filler words like "um", "like", do not fix grammar, do not summarize or skip anything). Split into short lines of at most about 12 words, breaking at natural pauses. For each line give "t": the time the line starts, as MM:SS measured from the beginning of the whole video. If nobody speaks, return an empty list.'

// 只需要声音：画面解析度低、每 5 秒一格就好（省额度）
export function transcribeBody(videoId: string, seg: number, duration: number): object {
  const [start, end] = segmentRange(seg, duration)
  return {
    contents: [
      {
        parts: [
          { file_data: { file_uri: `https://www.youtube.com/watch?v=${videoId}` }, video_metadata: { start_offset: `${start}s`, end_offset: `${end}s`, fps: 0.2 } },
          { text: PROMPT },
        ],
      },
    ],
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: { type: 'ARRAY', items: { type: 'OBJECT', properties: { t: { type: 'STRING' }, text: { type: 'STRING' } }, required: ['t', 'text'] } },
      mediaResolution: 'MEDIA_RESOLUTION_LOW',
    },
  }
}

// "1:05" / "01:05" / "1:02:03" / "03:10.5" / "65" / 65 → 秒；看不懂 → NaN
const toSec = (t: unknown) => (typeof t === 'number' ? t : typeof t === 'string' && /^\d+(:\d+){0,2}(\.\d+)?$/.test(t.trim()) ? t.trim().split(':').reduce((a, b) => a * 60 + Number(b), 0) : NaN)

// 模型回来的 JSON → 这一段的字幕。时间应该从影片开头算；要是这段不是第一段、全部都小于 3 分钟，就是从这段开头算的。
// null：看不懂（坏掉的 JSON、全部都不在这段里）→ 不能当成听写好了；[]：真的没人说话
export function parseLines(text: string, seg: number): Line[] | null {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return null
  }
  if (!Array.isArray(raw)) return null
  let lines = raw
    .map((x) => ({ t: toSec((x as { t?: unknown })?.t), text: String((x as { text?: unknown })?.text ?? '').trim() }))
    .filter((l) => Number.isFinite(l.t) && l.text)
  if (seg > 0 && lines.length && lines.every((l) => l.t < SEG)) lines = lines.map((l) => ({ ...l, t: l.t + seg * SEG }))
  const kept = lines.filter((l) => l.t >= seg * SEG - 2 && l.t <= (seg + 1) * SEG + 2).sort((a, b) => a.t - b.t)
  return raw.length > 0 && kept.length === 0 ? null : kept
}

const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}\s']/gu, '').replace(/\s+/g, ' ').trim()
const words = (s: string) => (s ? s.split(' ').length : 0)

// 一样的句子：文字一样，或短的那句（至少 3 个字）包在长的里面。So、Okay 这种短句、只有符号（♪）的行不算包含
function sameLine(a: string, b: string): boolean {
  const p = plain(a)
  const q = plain(b)
  if (!p || !q) return a.trim() === b.trim()
  if (p === q) return true
  const [short, long] = p.length < q.length ? [p, q] : [q, p]
  return words(short) >= 3 && long.includes(short)
}

// 新的一段合进已有的：两段交界常常同一句出现两次（时间差 2 秒内）→ 不要重复
export function mergeLines(have: Line[], add: Line[]): Line[] {
  const keep = add.filter((a) => !have.some((h) => Math.abs(h.t - a.t) <= 2 && sameLine(a.text, h.text)))
  return [...have, ...keep].sort((a, b) => a.t - b.t)
}

// 字幕文档 → 字幕。手机里没有、服务器也还没回（fromCache）：undefined，等服务器说有没有，免得重听已经有的段
export function subsOf(d: unknown, fromCache: boolean): Subs | null | undefined {
  if (d === undefined) return fromCache ? undefined : null
  const x = d as Partial<Subs>
  return Array.isArray(x.lines) && Array.isArray(x.segs) ? { lines: x.lines, segs: x.segs, updatedAt: x.updatedAt ?? 0 } : null
}

// 现在播到哪一行（-1：第一行还没开始）
export function lineAt(lines: Line[], sec: number): number {
  let i = -1
  for (let j = 0; j < lines.length && lines[j].t <= sec + 0.2; j++) i = j
  return i
}

// 那一行的原声：开始前 0.5 秒，到下一行开始后 0.3 秒（最多 10 秒；最后一行播 6 秒）
export function clipFor(lines: Line[], i: number): { sec: number; end: number } {
  const t = lines[i].t
  const next = lines[i + 1]
  return { sec: Math.max(0, t - 0.5), end: next ? Math.min(next.t + 0.3, t + 10) : t + 6 }
}

// 听写出错之后怎么办（message 是 geminiError 的中文）：等一下再试、这支影片不试了、或今天都不试了
export function nextStep(e: { status: number; message: string }): { wait?: number; stop?: 'video' | 'today'; show: string } {
  if (e.status === 429) return e.message.includes('今天') ? { stop: 'today', show: 'AI 字幕今天的免费额度用完了，明天会自动恢复。影片照常看。' } : { wait: 60_000, show: '请求太多，等一分钟后继续听写' }
  if (e.status === 503) return { wait: 30_000, show: 'Google 那边现在太忙，等一下自动再试' }
  if (e.status === 0) return { wait: 15_000, show: '没网，连网后继续听写' }
  if (e.status === 400 || e.status === 403)
    return e.message.includes('钥匙') ? { stop: 'video', show: '钥匙好像不对，去 Me 重新贴一次' } : { stop: 'video', show: '这支影片 AI 听不到（可能不是公开影片），先用 YouTube 自己的字幕' }
  return { wait: 60_000, show: `AI 字幕暂时出不来（错误 ${e.status}），等一下自动再试` }
}

// 同一段失败几次就先跳过这段、连续失败几次这支影片就不听写了（换回 YouTube 字幕），不会一直重试
export function failureAction(segFailures: number, streak: number): 'retry' | 'skip' | 'giveUp' {
  if (streak >= 6) return 'giveUp'
  return segFailures >= 3 ? 'skip' : 'retry'
}

// 今天的听写额度用完了：这次打开 App 的所有影片都先不听写，明天自动恢复
let stoppedDay: string | null = null
export const markStoppedToday = (now: number) => {
  stoppedDay = dateKey(now)
}
export const isStoppedToday = (now: number) => stoppedDay === dateKey(now)

// 听写一段：Flash-Lite 先，太忙就换（generate 会换）；出错直接往上丢（GeminiError，交给 nextStep）。
// 被挡下（例如背景音乐被当成歌词，RECITATION）、回来的看不懂：也当成出错，不能存成「这段好了」
export async function transcribeSeg(key: string, videoId: string, seg: number, duration: number): Promise<Line[]> {
  const { json } = await generate(key, rankModels(await modelsFor(key), 'lite'), transcribeBody(videoId, seg, duration))
  const c = json.candidates?.[0]
  const text = (c?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? '').join('')
  const lines = c && (c.finishReason ?? 'STOP') === 'STOP' ? parseLines(text, seg) : null
  if (!lines) throw new GeminiError('听写失败（没有结果）', 500)
  return lines
}
