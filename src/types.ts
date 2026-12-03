import type { SourceId } from './lib/feeds'
import type { Example } from './lib/dict'
import type { Expression, Register } from './lib/expressions'
import type { Line } from './lib/transcribe'
// 底部导航的五页；me 是从 Home 右上角头像进去的
export type NavPage = 'home' | 'watch' | 'read' | 'speak' | 'words'
export type Page = NavPage | 'me'

export type Accent = 'us' | 'uk'
export type BookId = 'ielts' | 'toefl' | 'expressions'
// aiSubs：看影片时要不要 AI 字幕（有 Gemini 钥匙才有用）
export type Settings = { dailyGoal: 15 | 20 | 30 | 45; newPerDay: number; accent: Accent; books: BookId[]; aiSubs: boolean; name?: string }

// 间隔复习的状态（规则见 lib/srs）：interval 以天为单位，due 是毫秒时间
export type SrsState = 'new' | 'learning' | 'review' | 'relearning'
// first：第一次学（第一次打分）的时间，用来算今天从词书学了几个新词
export type Srs = { state: SrsState; due: number; interval: number; ease: number; step: number; reps: number; lapses: number; last?: number; first?: number }

// 单词库：所有模块共用一个（users/{uid}/vocab/{vocabId}），同一个词从不同地方遇到只会多一个来源
export type VocabKind = 'word' | 'phrase' | 'idiom' | 'slang'
export type SourceType = 'book' | 'capture' | 'read' | 'watch' | 'speak'
// 从影片来的：sec 原声从第几秒开始播、end 播到第几秒
export type Source = { type: SourceType; at: number; book?: BookId; sentence?: string; title?: string; url?: string; videoId?: string; sec?: number; end?: number; note?: string }
export type VocabEntry = {
  id: string
  text: string
  kind: VocabKind
  zh: string[]
  en: string[]
  ipa?: string
  pos?: string
  examples: Example[]
  sources: Source[]
  note?: string
  register?: Register
  dialogue?: Expression['dialogue']
  similar?: string[]
  // 口语表达：过时的俚语、对话里实际出现的样子（挖空用）
  dated?: boolean
  match?: string
  srs: Srs
  createdAt: number
  updatedAt: number
}

// 新闻：scripts/news.mjs 写进 users/{uid}/news/{id}；readAt、saved 是 App 写的
export type Level = 'B1' | 'B2' | 'C1'
export type News = {
  id: string
  source: SourceId
  title: string
  summary: string
  url: string
  published: number
  fetchedAt: number
  paragraphs: string[]
  level: Level
  words: number
  minutes: number
  // 拿不到全文（付费墙、网站改版）：只有标题、摘要和连结
  partial?: boolean
  readAt?: number
  saved?: boolean
}

// 看过的影片：users/{uid}/videos/{videoId}（看到哪里，Home 的继续看）
export type Video = { id: string; title: string; channel: string; duration: number; pos: number; updatedAt: number }
// AI 字幕：users/{uid}/subs/{videoId}，跟影片清单分开（清单才不会每次都下载整份字幕）；segs 是听写好的段（每段 3 分钟）
export type Subs = { lines: Line[]; segs: number[]; updatedAt: number }
