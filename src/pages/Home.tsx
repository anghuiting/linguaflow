import { useEffect, useState } from 'react'
import { IconCheck, IconFlame, IconRead, IconSpeak, IconSpeaker, IconWatch, IconWords } from '../icons'
import { SOURCES } from '../lib/feeds'
import { easiestUnread } from '../lib/newsList'
import { continueVideo } from '../lib/videoList'
import { loadBook } from '../lib/books'
import { dateKey, expressionOfDay, streak } from '../lib/days'
import { KIND_ZH, REGISTER_ZH, type Expression } from '../lib/expressions'
import { bookBudget, deckFresh, dueCards, toIntroduce } from '../lib/queue'
import { nextLevel } from '../lib/speak'
import { speak } from '../lib/speech'
import { startOfDay } from '../lib/srs'
import { vocabId } from '../lib/vocab'
import { useDays } from '../store/days'
import { useNews } from '../store/news'
import { useSettings } from '../store/settings'
import { useSpeak } from '../store/speak'
import { useVideos } from '../store/videos'
import { addFromSource, useVocab } from '../store/vocab'
import { glass, Loading } from '../ui'
import type { WatchOpen } from './Watch'

// 早上 / 下午 / 晚上好
const greeting = (h: number) => (h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening')

// 首页：今日目标、连续天数、今天要做的、每日一句口语（照 docs/mockups/2026-12-02-nav-icons.png 左边）
export default function Home({ name, onReview, onWatch, onRead, onSpeak }: { name: string; onReview: () => void; onWatch: (open?: WatchOpen) => void; onRead: (id?: string) => void; onSpeak: (level?: string) => void }) {
  const vocab = useVocab()
  const days = useDays()
  const news = useNews()
  const videos = useVideos()
  const speakProgress = useSpeak()
  const settings = useSettings()
  const [expr, setExpr] = useState<Expression | null>(null)
  const today = dateKey(Date.now())
  useEffect(() => {
    loadBook('expressions')
      // 过时的俚语不拿来当每日一句
      .then((b) => setExpr(b.expressions![expressionOfDay(b.words.filter((w) => !b.expressions![w].dated), today)]))
      .catch(() => {})
  }, [today])

  if (!vocab || !days) return <Loading />
  const now = Date.now()
  const minutes = days[today]?.minutes ?? 0
  const pct = Math.min(1, minutes / settings.dailyGoal)
  const due = dueCards(vocab, now).length
  // 新词：这一轮会出现的（她存的全部、词书的到今天额度为止），加上还会从打开的词书拿的
  const budget = bookBudget(settings.newPerDay, vocab, startOfDay(now))
  const fresh = deckFresh(vocab, budget).length + (settings.books.length ? toIntroduce(budget, vocab) : 0)
  const reviewDone = due === 0 && fresh === 0
  const st = streak(days, today)
  // 今天比较容易的一篇（没有新闻时不显示这一行）；今天读完一篇就打勾
  const pick = easiestUnread(news ?? [], now)
  const readDone = (days[today]?.reads ?? 0) > 0
  // 继续看没看完的那支，没有就去找一支；今天看满 5 分钟就打勾
  const cont = continueVideo(videos ?? [], now)
  const watchDone = (days[today]?.watch ?? 0) >= 5
  // 口语的下一关；今天过了一关就打勾
  const next = speakProgress ? nextLevel(speakProgress) : null
  const speakDone = (days[today]?.levels ?? 0) > 0
  // 黑色的「下一件」：Review → Watch → Read → Speak（没有新闻时那一行不显示，跳过）
  const watchNext = !watchDone && reviewDone
  const readNext = !readDone && reviewDone && watchDone
  const speakNext = !speakDone && !!next && reviewDone && watchDone && (readDone || !pick)
  const R = 25
  const C = 2 * Math.PI * R

  return (
    <div className="space-y-4">
      <h1 className="text-[26px] leading-tight font-semibold tracking-tight">
        {greeting(new Date().getHours())},
        <br />
        {name}
      </h1>

      <div className={glass + ' flex items-center gap-3 px-4 py-3'}>
        <svg viewBox="0 0 60 60" className="size-[52px] -rotate-90" aria-hidden="true">
          <defs>
            <linearGradient id="goal" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="var(--color-lav)" />
              <stop offset="1" stopColor="var(--color-pink)" />
            </linearGradient>
          </defs>
          <circle cx="30" cy="30" r={R} fill="none" stroke="var(--color-on-blk)" strokeWidth="6" />
          <circle cx="30" cy="30" r={R} fill="none" stroke="url(#goal)" strokeWidth="6" strokeLinecap="round" strokeDasharray={`${pct * C} ${C}`} />
        </svg>
        <div>
          <p className="text-base font-semibold tabular-nums">
            {minutes} / {settings.dailyGoal} min
          </p>
          <p className="text-xs text-muted">Today's goal</p>
        </div>
        <span className="ml-auto flex items-center gap-1 rounded-full bg-blk px-3 py-1.5 text-xs font-semibold text-on-blk">
          <IconFlame className="size-3.5" />
          {st} {st === 1 ? 'day' : 'days'}
        </span>
      </div>

      <div>
        <p className="mb-2 px-1 text-xs font-semibold text-muted">Today</p>
        <button
          onClick={onReview}
          className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left active:opacity-60 ${reviewDone ? glass : 'bg-blk text-on-blk shadow-float'}`}
        >
          <span className={`flex size-8 items-center justify-center rounded-xl ${reviewDone ? 'bg-lav-soft text-lav-deep' : 'bg-on-blk text-blk'}`}>
            {reviewDone ? <IconCheck className="size-4" /> : <IconWords className="size-4" />}
          </span>
          <span className="flex-1">
            <span className="block text-sm font-semibold">Review</span>
            <span className={`block text-xs ${reviewDone ? 'text-muted' : 'text-on-blk/70'}`}>{reviewDone ? '今天都复习完了' : `${due} 个到期 · ${fresh} 个新词`}</span>
          </span>
        </button>
        <button
          onClick={() => onWatch(watchDone || !cont ? undefined : { id: cont.id, start: cont.pos })}
          className={`mt-2 flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left active:opacity-60 ${watchNext ? 'bg-blk text-on-blk shadow-float' : glass}`}
        >
          <span className={`flex size-8 shrink-0 items-center justify-center rounded-xl ${watchDone ? 'bg-lav-soft text-lav-deep' : watchNext ? 'bg-on-blk text-blk' : 'bg-on-blk text-ink'}`}>
            {watchDone ? <IconCheck className="size-4" /> : <IconWatch className="size-4" />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">{!watchDone && cont ? cont.title : 'Watch'}</span>
            <span className={`block text-xs ${watchNext ? 'text-on-blk/70' : 'text-muted'}`}>
              {watchDone ? '今天看过影片了' : cont ? `继续看 · 还剩 ${Math.max(1, Math.round((cont.duration - cont.pos) / 60))} 分钟` : '找一支影片看'}
            </span>
          </span>
        </button>
        {(pick || readDone) && (
          <button
            onClick={() => onRead(readDone ? undefined : pick?.id)}
            className={`mt-2 flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left active:opacity-60 ${readNext ? 'bg-blk text-on-blk shadow-float' : glass}`}
          >
            <span className={`flex size-8 shrink-0 items-center justify-center rounded-xl ${readDone ? 'bg-lav-soft text-lav-deep' : readNext ? 'bg-on-blk text-blk' : 'bg-on-blk text-ink'}`}>
              {readDone ? <IconCheck className="size-4" /> : <IconRead className="size-4" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{readDone ? 'Read' : pick!.title}</span>
              <span className={`block text-xs ${readNext ? 'text-on-blk/70' : 'text-muted'}`}>
                {readDone ? '今天读过新闻了' : `${SOURCES[pick!.source].name} · ${pick!.level} · ${pick!.minutes} min`}
              </span>
            </span>
          </button>
        )}
        <button
          onClick={() => onSpeak(speakDone || !next ? undefined : next.id)}
          className={`mt-2 flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left active:opacity-60 ${speakNext ? 'bg-blk text-on-blk shadow-float' : glass}`}
        >
          <span className={`flex size-8 shrink-0 items-center justify-center rounded-xl ${speakDone ? 'bg-lav-soft text-lav-deep' : speakNext ? 'bg-on-blk text-blk' : 'bg-on-blk text-ink'}`}>
            {speakDone ? <IconCheck className="size-4" /> : <IconSpeak className="size-4" />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">{!speakDone && next ? next.title : 'Speak'}</span>
            <span className={`block text-xs ${speakNext ? 'text-on-blk/70' : 'text-muted'}`}>
              {speakDone ? '今天过了一关' : !speakProgress ? '口语闯关' : next ? `Speak · Unit ${next.unit} ${next.boss ? 'Boss' : `第 ${next.n} 关`}` : '新的单元之后会有'}
            </span>
          </span>
        </button>
      </div>

      {expr && <ExpressionOfDay x={expr} saved={vocab.some((e) => e.id === vocabId(expr.text))} accent={settings.accent} />}
    </div>
  )
}

function ExpressionOfDay({ x, saved, accent }: { x: Expression; saved: boolean; accent: 'us' | 'uk' }) {
  return (
    <div>
      <p className="mb-2 px-1 text-xs font-semibold text-muted">Expression of the day</p>
      <div className="rounded-card border border-glass-edge bg-linear-135 from-glass to-pink-soft p-4 shadow-glass">
        <div className="flex items-start gap-2">
          <div className="flex-1">
            <p className="text-lg font-semibold">{x.text}</p>
            <p className="text-[11px] font-semibold text-lav-deep">
              {KIND_ZH[x.kind]} · {REGISTER_ZH[x.register]}
            </p>
          </div>
          <button onClick={() => speak(x.text, accent)} aria-label="Listen" className="flex size-9 items-center justify-center rounded-xl bg-on-blk/70 text-lav-deep active:opacity-60">
            <IconSpeaker className="size-5" />
          </button>
        </div>
        <p className="mt-1.5 text-sm">{x.zh}</p>
        <p className="mt-2 text-sm text-muted italic">"{x.dialogue.find((d) => d.line.toLowerCase().includes((x.match ?? x.text).toLowerCase()))?.line}"</p>
        <button className="mt-3 rounded-full bg-on-blk/70 px-3.5 py-1.5 text-xs font-semibold active:opacity-60 disabled:opacity-50" disabled={saved} onClick={() => addFromSource(x.text, { type: 'book', at: Date.now(), book: 'expressions' }, undefined, [], x)}>
          {saved ? 'In my words' : 'Save to my words'}
        </button>
      </div>
    </div>
  )
}
